import { supabase } from "@/lib/supabase";
import { cctvIndexedDB } from "@/lib/cctvIndexedDB";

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

export interface CCTVSignatureEntry {
  dataUrl: string; // Transparent PNG base64
  signedDate: string; // YYYY-MM-DD
  signedTime?: string; // HH:mm
}

export interface CCTVSignatures {
  inspector?: CCTVSignatureEntry; // ผู้รายงาน
  receiver?: CCTVSignatureEntry; // ผู้รับแจ้ง (ฝ่ายบุคคล)
  reviewer?: CCTVSignatureEntry; // ผู้ตรวจสอบ (ผอ.ความปลอดภัย)
  approver?: CCTVSignatureEntry; // ผู้อนุมัติ (ผู้บริหาร)
}

export interface CCTVReport {
  id?: number;
  report_no: string;
  report_date: string;
  report_hour: string;
  inspector_name: string;
  shift: string;
  notify_to_1: string; // ฝ่ายบุคคล (ณิชาพัฒน์ พรหมทา)
  notify_to_2: string; // ผอ.ความปลอดภัย (ไพบูลย์ ทองเจิม)
  notify_to_3?: string; // ผู้บริหาร (นิภาพร แสนสุข)
  overall_status: "ปกติ 100%" | "พบเหตุผิดปกติ";
  checkpoints: CCTVCheckpointItem[];
  general_remarks: string;
  signatures?: CCTVSignatures;
  created_at?: string;
  synced?: boolean;
}

const LEGACY_LOCAL_STORAGE_KEY = "cctv_standalone_monitoring_logs";
const REPORT_SIGS_MAP_KEY = "cctv_report_signatures_map";
const SAVED_SIGS_BY_NAME_KEY = "cctv_saved_signatures_by_name";

function getReportSignaturesMap(): Record<string, CCTVSignatures> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(REPORT_SIGS_MAP_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function getLegacyLocalReports(): CCTVReport[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LEGACY_LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function sortReportsNewest(list: CCTVReport[]): CCTVReport[] {
  return list.slice().sort((a, b) => {
    const dateDiff =
      new Date(b.report_date || 0).getTime() - new Date(a.report_date || 0).getTime();
    if (dateDiff !== 0) return dateDiff;
    const createdDiff =
      new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    if (createdDiff !== 0) return createdDiff;
    return (b.report_no || "").localeCompare(a.report_no || "");
  });
}

function packCheckpointsPayload(report: CCTVReport) {
  return {
    items: report.checkpoints || [],
    notify_to_3: report.notify_to_3 || "นิภาพร แสนสุข",
    signatures: report.signatures || {},
  };
}

function unpackRowToReport(
  row: Record<string, unknown>,
  sigMap: Record<string, CCTVSignatures>
): CCTVReport {
  const rawCp = row.checkpoints as
    | CCTVCheckpointItem[]
    | { items?: CCTVCheckpointItem[]; notify_to_3?: string; signatures?: CCTVSignatures }
    | null;

  let checkpoints: CCTVCheckpointItem[] = [];
  let notifyTo3 = (row.notify_to_3 as string) || "นิภาพร แสนสุข";
  let signatures: CCTVSignatures | undefined =
    (row.signatures as CCTVSignatures | undefined) || sigMap[String(row.report_no || "")];

  if (Array.isArray(rawCp)) {
    checkpoints = rawCp;
  } else if (rawCp && typeof rawCp === "object") {
    checkpoints = Array.isArray(rawCp.items) ? rawCp.items : [];
    if (rawCp.notify_to_3) notifyTo3 = rawCp.notify_to_3;
    if (rawCp.signatures && Object.keys(rawCp.signatures).length > 0) {
      signatures = rawCp.signatures;
    }
  }

  return {
    id: row.id as number | undefined,
    report_no: String(row.report_no || ""),
    report_date: String(row.report_date || ""),
    report_hour: String(row.report_hour || ""),
    inspector_name: String(row.inspector_name || ""),
    shift: String(row.shift || ""),
    notify_to_1: String(row.notify_to_1 || "ณิชาพัฒน์ พรหมทา"),
    notify_to_2: String(row.notify_to_2 || "ไพบูลย์ ทองเจิม"),
    notify_to_3: notifyTo3,
    overall_status:
      row.overall_status === "พบเหตุผิดปกติ" ? "พบเหตุผิดปกติ" : "ปกติ 100%",
    checkpoints,
    general_remarks: String(row.general_remarks || ""),
    signatures,
    created_at: row.created_at as string | undefined,
    synced: true,
  };
}

async function migrateLegacyLocalStorageToIndexedDB(): Promise<void> {
  if (typeof window === "undefined") return;
  const legacy = getLegacyLocalReports();
  if (legacy.length === 0) return;
  const sigMap = getReportSignaturesMap();
  try {
    for (const item of legacy) {
      const merged: CCTVReport = {
        ...item,
        signatures: item.signatures || sigMap[item.report_no],
      };
      await cctvIndexedDB.putReport(merged);
    }
    // Clear legacy key after successful migration to free localStorage space
    localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY);
  } catch (e) {
    console.warn("Legacy migration warning:", e);
  }
}

export const cctvService = {
  async saveReport(
    report: CCTVReport
  ): Promise<{ success: boolean; source: "supabase" | "local"; error?: string }> {
    const recordToStore: CCTVReport = {
      ...report,
      notify_to_1: report.notify_to_1 || "ณิชาพัฒน์ พรหมทา",
      notify_to_2: report.notify_to_2 || "ไพบูลย์ ทองเจิม",
      notify_to_3: report.notify_to_3 || "นิภาพร แสนสุข",
      created_at: report.created_at || new Date().toISOString(),
      synced: false,
    };

    // 1. Always save full report (with all photos & signatures) permanently to IndexedDB
    let localSaved = false;
    try {
      await cctvIndexedDB.putReport(recordToStore);
      localSaved = true;
    } catch (idbErr) {
      console.warn("IndexedDB save error, falling back to localStorage:", idbErr);
      try {
        const list = getLegacyLocalReports();
        const idx = list.findIndex((x) => x.report_no === recordToStore.report_no);
        if (idx >= 0) list[idx] = recordToStore;
        else list.unshift(recordToStore);
        localStorage.setItem(LEGACY_LOCAL_STORAGE_KEY, JSON.stringify(list.slice(0, 10)));
        localSaved = true;
      } catch (lsErr) {
        console.warn("Fallback localStorage save error:", lsErr);
      }
    }

    // 2. Try syncing to Supabase Cloud using ONLY verified existing columns
    // (notify_to_3 & signatures are packed safely inside checkpoints jsonb)
    try {
      const payload = {
        report_no: recordToStore.report_no,
        report_date: recordToStore.report_date,
        report_hour: recordToStore.report_hour,
        inspector_name: recordToStore.inspector_name,
        shift: recordToStore.shift,
        notify_to_1: recordToStore.notify_to_1,
        notify_to_2: recordToStore.notify_to_2,
        overall_status: recordToStore.overall_status,
        checkpoints: packCheckpointsPayload(recordToStore),
        general_remarks: recordToStore.general_remarks || "-",
      };

      const { error } = await supabase
        .from("cctv_monitoring_logs")
        .upsert(payload, { onConflict: "report_no" });

      if (error) {
        console.warn("Supabase save warning (kept safely in IndexedDB):", error.message);
        return { success: localSaved, source: "local", error: error.message };
      }

      // Mark IndexedDB copy as synced
      try {
        await cctvIndexedDB.putReport({ ...recordToStore, synced: true });
      } catch {
        // ignore
      }

      return { success: true, source: "supabase" };
    } catch (err: unknown) {
      const msg = (err as Error)?.message || "Unknown error";
      console.warn("Supabase network error, stored in IndexedDB:", msg);
      return { success: localSaved, source: "local", error: msg };
    }
  },

  async getAllReports(): Promise<CCTVReport[]> {
    await migrateLegacyLocalStorageToIndexedDB();

    let localReports: CCTVReport[] = [];
    try {
      localReports = await cctvIndexedDB.getAllReports();
    } catch {
      localReports = getLegacyLocalReports();
    }

    const mergedMap = new Map<string, CCTVReport>();
    localReports.forEach((r) => mergedMap.set(r.report_no, r));

    // Fetch remote Cloud reports & merge
    try {
      const { data, error } = await supabase
        .from("cctv_monitoring_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);

      if (!error && Array.isArray(data) && data.length > 0) {
        const sigMap = getReportSignaturesMap();
        for (const row of data) {
          const remote = unpackRowToReport(row as Record<string, unknown>, sigMap);
          const localExisting = mergedMap.get(remote.report_no);
          // Preserve local signatures if remote doesn't have them
          if (localExisting?.signatures && (!remote.signatures || Object.keys(remote.signatures).length === 0)) {
            remote.signatures = localExisting.signatures;
          }
          mergedMap.set(remote.report_no, remote);
          // Cache remote report in IndexedDB for instant offline access
          cctvIndexedDB.putReport(remote).catch(() => {});
        }
      }
    } catch (e) {
      console.warn("Could not fetch remote reports, using IndexedDB:", e);
    }

    return sortReportsNewest(Array.from(mergedMap.values()));
  },

  async syncAllLocalToCloud(): Promise<{ syncedCount: number; failedCount: number; lastError?: string }> {
    let localReports: CCTVReport[] = [];
    try {
      localReports = await cctvIndexedDB.getAllReports();
    } catch {
      localReports = getLegacyLocalReports();
    }
    const unsynced = localReports.filter((r) => !r.synced);
    let syncedCount = 0;
    let failedCount = 0;
    let lastError: string | undefined;

    for (const report of unsynced) {
      const res = await this.saveReport(report);
      if (res.source === "supabase") {
        syncedCount++;
      } else {
        failedCount++;
        lastError = res.error;
      }
    }
    return { syncedCount, failedCount, lastError };
  },

  async importReports(reports: CCTVReport[]): Promise<number> {
    let count = 0;
    for (const r of reports) {
      if (r && r.report_no) {
        await cctvIndexedDB.putReport(r);
        count++;
      }
    }
    return count;
  },

  async deleteReport(reportNo: string): Promise<boolean> {
    try {
      await cctvIndexedDB.deleteReport(reportNo);
    } catch {
      // ignore
    }
    if (typeof window !== "undefined") {
      try {
        const current = getLegacyLocalReports();
        if (current.length > 0) {
          const filtered = current.filter((item) => item.report_no !== reportNo);
          localStorage.setItem(LEGACY_LOCAL_STORAGE_KEY, JSON.stringify(filtered));
        }
      } catch {
        // ignore
      }
    }

    try {
      await supabase.from("cctv_monitoring_logs").delete().eq("report_no", reportNo);
    } catch (e) {
      console.warn("Delete from Supabase failed:", e);
    }

    return true;
  },

  async clearLocalHistory(): Promise<void> {
    try {
      await cctvIndexedDB.clearAll();
    } catch {
      // ignore
    }
    if (typeof window !== "undefined") {
      localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY);
    }
  },

  getSavedSignaturesByName(): Record<string, string> {
    if (typeof window === "undefined") return {};
    try {
      const raw = localStorage.getItem(SAVED_SIGS_BY_NAME_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  },

  saveSignatureForName(name: string, dataUrl: string): void {
    if (typeof window === "undefined" || !name.trim() || !dataUrl) return;
    try {
      const map = this.getSavedSignaturesByName();
      map[name.trim()] = dataUrl;
      localStorage.setItem(SAVED_SIGS_BY_NAME_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  },
};
