import { supabase } from "@/lib/supabase";

export interface CCTVCheckpointItem {
  id: string;
  index: number;
  title: string;
  photoUrl: string;
  status: "ปกติ" | "ผิดปกติ";
  notes: string;
  sizeKB?: number;
  savingsPercent?: number;
}

export interface CCTVReport {
  id?: number;
  report_no: string;
  report_date: string;
  report_hour: string;
  inspector_name: string;
  shift: string;
  notify_to_1: string; // ฝ่ายบุคคล (ณิชาพัชร พรมทา)
  notify_to_2: string; // ผอ.ความปลอดภัย (ไพบูลย์ ทองเจิม)
  notify_to_3?: string; // ผู้บริหาร (นิภาพร แสนสุข)
  overall_status: "ปกติ 100%" | "พบเหตุผิดปกติ";
  checkpoints: CCTVCheckpointItem[];
  general_remarks: string;
  created_at?: string;
  synced?: boolean;
}

const LOCAL_STORAGE_KEY = "cctv_standalone_monitoring_logs";

export const cctvService = {
  async saveReport(report: CCTVReport): Promise<{ success: boolean; source: "supabase" | "local"; error?: string }> {
    // 1. Save locally with robust quota protection
    try {
      if (typeof window !== "undefined") {
        let localList = this.getLocalReports();
        const existingIdx = localList.findIndex((item) => item.report_no === report.report_no);
        if (existingIdx >= 0) {
          localList[existingIdx] = { ...report, synced: false };
        } else {
          localList.unshift({ ...report, synced: false });
        }

        // Limit local list to 8 reports max
        if (localList.length > 8) {
          localList = localList.slice(0, 8);
        }

        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(localList));
        } catch (quotaErr) {
          console.warn("Storage quota reached, trimming older photos:", quotaErr);
          const leanList = localList.map((item, idx) => {
            if (idx === 0) return item;
            return {
              ...item,
              checkpoints: item.checkpoints?.map((cp) => ({ ...cp, photoUrl: "" })) || [],
            };
          });
          try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(leanList));
          } catch {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(leanList.slice(0, 2)));
          }
        }
      }
    } catch (e) {
      console.warn("LocalStorage save error:", e);
    }

    // 2. Try inserting / updating in Supabase
    try {
      const payload = {
        report_no: report.report_no,
        report_date: report.report_date,
        report_hour: report.report_hour,
        inspector_name: report.inspector_name,
        shift: report.shift,
        notify_to_1: report.notify_to_1 || "ณิชาพัชร พรมทา",
        notify_to_2: report.notify_to_2 || "ไพบูลย์ ทองเจิม",
        notify_to_3: report.notify_to_3 || "นิภาพร แสนสุข",
        overall_status: report.overall_status,
        checkpoints: report.checkpoints,
        general_remarks: report.general_remarks || "-",
      };

      const { error } = await supabase
        .from("cctv_monitoring_logs")
        .upsert(payload, { onConflict: "report_no" });

      if (error) {
        console.warn("Supabase save warning (fallback to local):", error.message);
        return { success: true, source: "local", error: error.message };
      }

      // Mark local copy as synced
      if (typeof window !== "undefined") {
        const localList = this.getLocalReports();
        const idx = localList.findIndex((item) => item.report_no === report.report_no);
        if (idx >= 0) {
          localList[idx].synced = true;
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(localList));
        }
      }

      return { success: true, source: "supabase" };
    } catch (err: unknown) {
      const msg = (err as Error)?.message || "Unknown error";
      console.warn("Supabase network error, stored in LocalStorage:", msg);
      return { success: true, source: "local", error: msg };
    }
  },

  async getAllReports(): Promise<CCTVReport[]> {
    const localReports = this.getLocalReports();

    try {
      const { data, error } = await supabase
        .from("cctv_monitoring_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (!error && Array.isArray(data) && data.length > 0) {
        const remoteReports: CCTVReport[] = data.map((row) => ({
          id: row.id,
          report_no: row.report_no,
          report_date: row.report_date,
          report_hour: row.report_hour,
          inspector_name: row.inspector_name,
          shift: row.shift,
          notify_to_1: row.notify_to_1 || "ณิชาพัชร พรมทา",
          notify_to_2: row.notify_to_2 || "ไพบูลย์ ทองเจิม",
          notify_to_3: row.notify_to_3 || "นิภาพร แสนสุข",
          overall_status: row.overall_status,
          checkpoints: row.checkpoints || [],
          general_remarks: row.general_remarks || "",
          created_at: row.created_at,
          synced: true,
        }));

        const mergedMap = new Map<string, CCTVReport>();
        remoteReports.forEach((r) => mergedMap.set(r.report_no, r));
        localReports.forEach((r) => {
          if (!mergedMap.has(r.report_no)) {
            mergedMap.set(r.report_no, r);
          }
        });

        const result = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.report_date).getTime() - new Date(a.report_date).getTime()
        );

        if (typeof window !== "undefined") {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(result));
        }

        return result;
      }
    } catch (e) {
      console.warn("Could not fetch remote reports, using local:", e);
    }

    return localReports;
  },

  getLocalReports(): CCTVReport[] {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  async deleteReport(reportNo: string): Promise<boolean> {
    if (typeof window !== "undefined") {
      const current = this.getLocalReports();
      const filtered = current.filter((item) => item.report_no !== reportNo);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(filtered));
    }

    try {
      await supabase.from("cctv_monitoring_logs").delete().eq("report_no", reportNo);
    } catch (e) {
      console.warn("Delete from Supabase failed:", e);
    }

    return true;
  },

  clearLocalHistory(): void {
    if (typeof window !== "undefined") {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    }
  },
};
