import { CCTVReport } from "./cctvService";

export interface TelegramConfig {
  botToken: string;
  chatId: string;
  enabled: boolean;
  sendPhotos: boolean;
}

const TELEGRAM_CONFIG_KEY = "cctv_telegram_config";

// Default config: can be set in UI or loaded from env
export const DEFAULT_TELEGRAM_CONFIG: TelegramConfig = {
  botToken: process.env.NEXT_PUBLIC_TELEGRAM_BOT_TOKEN || "",
  chatId: process.env.NEXT_PUBLIC_TELEGRAM_CHAT_ID || "",
  enabled: true,
  sendPhotos: true,
};

export const telegramService = {
  /**
   * Load saved Telegram configuration from LocalStorage or env.
   */
  getConfig(): TelegramConfig {
    if (typeof window === "undefined") return DEFAULT_TELEGRAM_CONFIG;
    try {
      const raw = localStorage.getItem(TELEGRAM_CONFIG_KEY);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch {}
    return DEFAULT_TELEGRAM_CONFIG;
  },

  /**
   * Save Telegram configuration.
   */
  saveConfig(config: TelegramConfig): void {
    if (typeof window !== "undefined") {
      localStorage.setItem(TELEGRAM_CONFIG_KEY, JSON.stringify(config));
    }
  },

  /**
   * Send CCTV report summary to Telegram.
   */
  async sendReportNotification(
    report: CCTVReport,
    customConfig?: Partial<TelegramConfig>
  ): Promise<{ success: boolean; message: string }> {
    const config = { ...this.getConfig(), ...customConfig };

    if (!config.enabled) {
      return { success: false, message: "Telegram notification is disabled" };
    }

    if (!config.botToken || !config.chatId) {
      return {
        success: false,
        message: "ยังไม่ได้ระบุ Telegram Bot Token หรือ Chat ID",
      };
    }

    // 1. Build beautiful Thai message
    const isNormal = report.overall_status === "ปกติ 100%";
    const statusIcon = isNormal ? "✅" : "⚠️";

    const checkpointLines = (report.checkpoints || [])
      .map((cp) => {
        const cpIcon = cp.status === "ปกติ" ? "🟢" : "🔴";
        const hasPhoto = cp.photoUrl ? "📷" : "";
        const noteStr = cp.notes ? ` (${cp.notes})` : "";
        return `${cpIcon} ${cp.title}: ${cp.status} ${hasPhoto}${noteStr}`;
      })
      .join("\n");

    const messageText = `
🚨 *รายงานการเฝ้าระวังกล้องวงจรปิด CCTV ประจำวัน*
━━━━━━━━━━━━━━━━━━━━
📋 *เลขที่เอกสาร:* \`${report.report_no}\`
📅 *วันที่:* ${report.report_date} | *เวลา:* ${report.report_hour}
👮 *ผู้รายงาน (รปภ.):* *${report.inspector_name}*
⏰ *กะการทำงาน:* ${report.shift}

📊 *สรุปสถานการณ์:* ${statusIcon} *${report.overall_status}*

📍 *จุดตรวจทั้งหมด (${report.checkpoints?.length || 0} จุด):*
${checkpointLines}

📝 *หมายเหตุเพิ่มเติม:*
${report.general_remarks || "-"}
━━━━━━━━━━━━━━━━━━━━
📩 *แจ้งไปยัง:* ${report.notify_to_1} (ฝ่ายบุคคล)
🛡️ *ผอ.ความปลอดภัย:* *${report.notify_to_2}*
🏢 *ผู้บริหาร:* *${report.notify_to_3 || "นิภาพร แสนสุข"}*
    `.trim();

    try {
      // Send text message via Telegram Bot API
      const res = await fetch(
        `https://api.telegram.org/bot${config.botToken}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: config.chatId,
            text: messageText,
            parse_mode: "Markdown",
          }),
        }
      );

      const data = await res.json();
      if (!data.ok) {
        throw new Error(data.description || "Telegram API error");
      }

      // 2. Optionally send checkpoint photos
      if (config.sendPhotos && report.checkpoints) {
        for (const cp of report.checkpoints) {
          if (cp.photoUrl && cp.photoUrl.startsWith("data:image")) {
            await this.sendBase64Photo(
              config.botToken,
              config.chatId,
              cp.photoUrl,
              `📸 ${cp.title} (${cp.status}) - ${report.report_no}`
            );
          }
        }
      }

      return { success: true, message: "ส่งเข้า Telegram เรียบร้อยแล้ว" };
    } catch (err: unknown) {
      const msg = (err as Error)?.message || "Failed to send to Telegram";
      console.warn("Telegram notification error:", msg);
      return { success: false, message: msg };
    }
  },

  /**
   * Helper to send base64 photo to Telegram.
   */
  async sendBase64Photo(
    token: string,
    chatId: string,
    base64Data: string,
    caption: string
  ): Promise<boolean> {
    try {
      // Convert base64 to Blob
      const byteString = atob(base64Data.split(",")[1]);
      const mimeString = base64Data.split(",")[0].split(":")[1].split(";")[0];
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      const blob = new Blob([ab], { type: mimeString });

      const formData = new FormData();
      formData.append("chat_id", chatId);
      formData.append("photo", blob, "cctv_snapshot.jpg");
      formData.append("caption", caption);

      const res = await fetch(
        `https://api.telegram.org/bot${token}/sendPhoto`,
        {
          method: "POST",
          body: formData,
        }
      );
      const data = await res.json();
      return data.ok;
    } catch {
      return false;
    }
  },

  /**
   * Test sending a simple ping to verify token and chat ID.
   */
  async testConnection(
    botToken: string,
    chatId: string
  ): Promise<{ success: boolean; message: string }> {
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${botToken}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: "🔔 *ทดสอบการเชื่อมต่อระบบรายงาน CCTV*\nระบบเชื่อมต่อกับ Telegram ของ คุณไพบูลย์ สำเร็จเรียบร้อยแล้วครับ! ✅",
            parse_mode: "Markdown",
          }),
        }
      );
      const data = await res.json();
      if (data.ok) {
        return { success: true, message: "เชื่อมต่อ Telegram สำเร็จ!" };
      }
      return { success: false, message: data.description || "ส่งไม่สำเร็จ" };
    } catch (e) {
      return { success: false, message: (e as Error).message };
    }
  },
};
