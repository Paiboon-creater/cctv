"use client";

import React, { useState, useEffect, useRef } from "react";
import { compressImage } from "@/lib/imageCompression";
import { cctvService, CCTVCheckpointItem, CCTVReport, CCTVSignatures } from "@/services/cctvService";
import { telegramService, TelegramConfig } from "@/services/telegramService";
import SignaturePadModal from "@/components/SignaturePadModal";
import {
  Video,
  Camera,
  ShieldCheck,
  ShieldAlert,
  Save,
  Printer,
  RotateCcw,
  History,
  PlusCircle,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  User,
  Sun,
  Send,
  UserCheck,
  X,
  FileText,
  Sparkles,
  Settings,
  Bell,
  PenTool,
  BookmarkCheck,
} from "lucide-react";

const DEFAULT_INSPECTORS = ["สะเอาะ คำบุปผา", "ละมัย บุญทูล"];
const DEFAULT_NOTIFY_1 = "ณิชาพัฒน์ พรหมทา"; // ฝ่ายบุคคล
const DEFAULT_NOTIFY_2 = "ไพบูลย์ ทองเจิม"; // ผอ.ความปลอดภัย
const DEFAULT_NOTIFY_3 = "นิภาพร แสนสุข"; // ผู้บริหาร

const INITIAL_CHECKPOINTS: CCTVCheckpointItem[] = [
  { id: "cp_1", index: 1, title: "1. ป้อมยามหน้าโรงงาน", photoUrl: "", status: "ปกติ", notes: "" },
  { id: "cp_2", index: 2, title: "2. บริเวณโกดังสินค้า", photoUrl: "", status: "ปกติ", notes: "" },
  { id: "cp_3", index: 3, title: "3. บริเวณโหลดสินค้า", photoUrl: "", status: "ปกติ", notes: "" },
  { id: "cp_4", index: 4, title: "4. อื่นๆ (ระบุเพิ่ม)", photoUrl: "", status: "ปกติ", notes: "" },
];

export default function CCTVStandaloneApp() {
  // Form State
  const [reportNo, setReportNo] = useState("");
  const [reportDate, setReportDate] = useState("");
  const [reportHour, setReportHour] = useState("");
  const [inspectorName, setInspectorName] = useState(DEFAULT_INSPECTORS[0]);
  const [customInspector, setCustomInspector] = useState("");
  const [shift, setShift] = useState("กะกลางคืน (19:00 - 07:00)");
  const [notifyTo1, setNotifyTo1] = useState(DEFAULT_NOTIFY_1);
  const [notifyTo2, setNotifyTo2] = useState(DEFAULT_NOTIFY_2);
  const [notifyTo3, setNotifyTo3] = useState(DEFAULT_NOTIFY_3);
  const [overallStatus, setOverallStatus] = useState<"ปกติ 100%" | "พบเหตุผิดปกติ">("ปกติ 100%");
  const [checkpoints, setCheckpoints] = useState<CCTVCheckpointItem[]>(INITIAL_CHECKPOINTS);
  const [generalRemarks, setGeneralRemarks] = useState("");
  const [signatures, setSignatures] = useState<CCTVSignatures>({});
  const [savedSigsMap, setSavedSigsMap] = useState<Record<string, string>>({});
  const [activeSignRole, setActiveSignRole] = useState<keyof CCTVSignatures | null>(null);

  // UI & History State
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyList, setHistoryList] = useState<CCTVReport[]>([]);
  const [historyCount, setHistoryCount] = useState(0);
  const [historySearch, setHistorySearch] = useState("");
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [compressingId, setCompressingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: "success" | "error" | "info" } | null>(null);

  // Telegram Notification State
  const [telegramModalOpen, setTelegramModalOpen] = useState(false);
  const [telegramConfig, setTelegramConfig] = useState<TelegramConfig>({
    botToken: "",
    chatId: "",
    enabled: true,
    sendPhotos: true,
  });
  const [isTestingTg, setIsTestingTg] = useState(false);

  const fileInputRefs = useRef<{ [key: string]: HTMLInputElement | null }>({});

  useEffect(() => {
    initDefaultValues();
    loadHistoryData();
    setTelegramConfig(telegramService.getConfig());
    setSavedSigsMap(cctvService.getSavedSignaturesByName());
  }, []);

  const initDefaultValues = () => {
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];
    setReportDate(todayStr);

    const currentHour = now.getHours().toString().padStart(2, "0") + ":00 น.";
    setReportHour(currentHour);

    const randomNum = Math.floor(100 + Math.random() * 900);
    const dateCode = todayStr.replace(/-/g, "");
    setReportNo(`CCTV-${dateCode}-${randomNum}`);
  };

  const loadHistoryData = async () => {
    try {
      const reports = await cctvService.getAllReports();
      setHistoryList(reports);
      setHistoryCount(reports.length);
    } catch {
      // ignore
    }
  };

  const showToast = (text: string, type: "success" | "error" | "info" = "success") => {
    setToastMsg({ text, type });
    setTimeout(() => {
      setToastMsg(null);
    }, 3000);
  };

  const hourOptions: string[] = [];
  for (let i = 0; i < 24; i++) {
    hourOptions.push(i.toString().padStart(2, "0") + ":00 น.");
  }

  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>, cpId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCompressingId(cpId);
    try {
      const res = await compressImage(file, 1200, 1200, 0.72);

      setCheckpoints((prev) =>
        prev.map((cp) =>
          cp.id === cpId
            ? {
                ...cp,
                photoUrl: res.base64,
                sizeKB: res.compressedSizeKB,
                savingsPercent: res.savingsPercent,
              }
            : cp
        )
      );

      showToast(
        `บีบอัดรูปภาพแล้ว (${res.compressedSizeKB} KB ลดขนาดลง ${res.savingsPercent}%)`,
        "success"
      );
    } catch (err) {
      console.error(err);
      showToast("เกิดข้อผิดพลาดในการประมวลผลรูปภาพ", "error");
    } finally {
      setCompressingId(null);
      if (fileInputRefs.current[cpId]) {
        fileInputRefs.current[cpId]!.value = "";
      }
    }
  };

  const removePhoto = (cpId: string) => {
    setCheckpoints((prev) =>
      prev.map((cp) =>
        cp.id === cpId ? { ...cp, photoUrl: "", sizeKB: undefined, savingsPercent: undefined } : cp
      )
    );
  };

  const updateCheckpointStatus = (cpId: string, status: "ปกติ" | "ผิดปกติ") => {
    setCheckpoints((prev) =>
      prev.map((cp) => (cp.id === cpId ? { ...cp, status } : cp))
    );
  };

  const updateCheckpointNotes = (cpId: string, notes: string) => {
    setCheckpoints((prev) =>
      prev.map((cp) => (cp.id === cpId ? { ...cp, notes } : cp))
    );
  };

  const updateCheckpointTitle = (cpId: string, title: string) => {
    setCheckpoints((prev) =>
      prev.map((cp) => (cp.id === cpId ? { ...cp, title } : cp))
    );
  };

  const addCustomCheckpoint = () => {
    const newId = `cp_${Date.now()}`;
    const newIndex = checkpoints.length + 1;
    setCheckpoints((prev) => [
      ...prev,
      {
        id: newId,
        index: newIndex,
        title: `${newIndex}. จุดตรวจพิเศษ (ระบุสถานที่)`,
        photoUrl: "",
        status: "ปกติ",
        notes: "",
      },
    ]);
  };

  const removeCustomCheckpoint = (cpId: string) => {
    setCheckpoints((prev) => {
      const filtered = prev.filter((cp) => cp.id !== cpId);
      return filtered.map((cp, idx) => ({ ...cp, index: idx + 1 }));
    });
  };

  const effectiveInspector = inspectorName === "OTHER" ? customInspector.trim() || "ไม่ระบุชื่อ" : inspectorName;

  const handleSave = async (): Promise<boolean> => {
    setIsSaving(true);
    try {
      const reportData: CCTVReport = {
        report_no: reportNo,
        report_date: reportDate,
        report_hour: reportHour,
        inspector_name: effectiveInspector,
        shift: shift,
        notify_to_1: notifyTo1,
        notify_to_2: notifyTo2,
        notify_to_3: notifyTo3,
        overall_status: overallStatus,
        checkpoints: checkpoints,
        general_remarks: generalRemarks,
        signatures: signatures,
        created_at: new Date().toISOString(),
      };

      const res = await cctvService.saveReport(reportData);
      await loadHistoryData();

      // Send to Telegram if configured
      let tgSent = false;
      try {
        const tgRes = await telegramService.sendReportNotification(reportData);
        if (tgRes.success) {
          tgSent = true;
        }
      } catch (tgErr) {
        console.warn("Telegram notification error:", tgErr);
      }

      if (tgSent) {
        showToast("บันทึกประวัติและส่งแจ้งเตือน Telegram เรียบร้อย 📲", "success");
      } else if (res.source === "supabase") {
        showToast("บันทึกประวัติขึ้น Cloud สำเร็จเรียบร้อย ☁️", "success");
      } else if (res.success) {
        showToast("บันทึกประวัติในเครื่องเรียบร้อย (เก็บภาพ+ลายเซ็นครบ) 💾", "success");
      } else {
        showToast("ไม่สามารถบันทึกประวัติได้ กรุณาลองใหม่", "error");
      }
      return true;
    } catch (e) {
      console.error(e);
      showToast("เกิดข้อผิดพลาดในการบันทึก", "error");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handlePrint = () => {
    // 1. Trigger background save asynchronously without delaying the print event
    handleSave().catch((err) => console.warn("Background save before print:", err));

    // 2. Open print dialog immediately so browser never blocks the user gesture
    setTimeout(() => {
      window.print();
    }, 50);
  };

  const handleReset = () => {
    if (confirm("ต้องการล้างข้อมูลเพื่อเริ่มบันทึกรอบใหม่หรือไม่?")) {
      setCheckpoints(INITIAL_CHECKPOINTS.map((cp) => ({ ...cp, photoUrl: "", notes: "", status: "ปกติ" })));
      setGeneralRemarks("");
      setOverallStatus("ปกติ 100%");
      setInspectorName(DEFAULT_INSPECTORS[0]);
      setCustomInspector("");
      setNotifyTo1(DEFAULT_NOTIFY_1);
      setNotifyTo2(DEFAULT_NOTIFY_2);
      setNotifyTo3(DEFAULT_NOTIFY_3);
      setSignatures({});
      initDefaultValues();
      showToast("สร้างแบบฟอร์มรอบใหม่เรียบร้อย", "info");
    }
  };

  const handleLoadRecord = (record: CCTVReport) => {
    setReportNo(record.report_no);
    setReportDate(record.report_date);
    setReportHour(record.report_hour);

    if (DEFAULT_INSPECTORS.includes(record.inspector_name)) {
      setInspectorName(record.inspector_name);
      setCustomInspector("");
    } else {
      setInspectorName("OTHER");
      setCustomInspector(record.inspector_name);
    }

    setShift(record.shift || "กะกลางคืน (19:00 - 07:00)");
    setNotifyTo1(record.notify_to_1 || DEFAULT_NOTIFY_1);
    setNotifyTo2(record.notify_to_2 || DEFAULT_NOTIFY_2);
    setNotifyTo3(record.notify_to_3 || DEFAULT_NOTIFY_3);
    setOverallStatus(record.overall_status);
    setGeneralRemarks(record.general_remarks || "");
    setCheckpoints(record.checkpoints || []);
    setSignatures(record.signatures || {});

    setHistoryModalOpen(false);
    showToast(`โหลดรายงานเลขที่ ${record.report_no} แล้ว`, "success");
  };

  const formatDateThai = (dateStr: string) => {
    if (!dateStr) return "";
    const months = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
    const parts = dateStr.split("-");
    if (parts.length !== 3) return dateStr;
    const year = parseInt(parts[0]) + 543;
    const month = months[parseInt(parts[1]) - 1];
    const day = parseInt(parts[2]);
    return `${day} ${month} ${year}`;
  };

  const formatShortThaiDateParts = (dateStr?: string) => {
    if (!dateStr) return null;
    const parts = dateStr.split("-");
    if (parts.length !== 3) return null;
    const dd = parts[2].padStart(2, "0");
    const mm = parts[1].padStart(2, "0");
    const yy = String((parseInt(parts[0], 10) + 543) % 100).padStart(2, "0");
    return { dd, mm, yy };
  };

  const signerConfigs: {
    key: keyof CCTVSignatures;
    roleShort: string;
    roleFull: string;
    positionLine: string;
    name: string;
  }[] = [
    {
      key: "inspector",
      roleShort: "ผู้รายงาน",
      roleFull: "ผู้รายงาน (รปภ.)",
      positionLine: "เจ้าหน้าที่ รปภ. ประจำตู้ CCTV",
      name: effectiveInspector,
    },
    {
      key: "receiver",
      roleShort: "ผู้รับแจ้ง",
      roleFull: "ผู้รับแจ้ง (ฝ่ายบุคคล)",
      positionLine: "ตำแหน่ง: เจ้าหน้าที่ฝ่ายบุคคล",
      name: notifyTo1 || DEFAULT_NOTIFY_1,
    },
    {
      key: "reviewer",
      roleShort: "ผู้ตรวจสอบ",
      roleFull: "ผู้ตรวจสอบ (ผอ.ความปลอดภัย)",
      positionLine: "ตำแหน่ง: ผู้อำนวยการฝ่ายความปลอดภัย",
      name: notifyTo2 || DEFAULT_NOTIFY_2,
    },
    {
      key: "approver",
      roleShort: "ผู้อนุมัติ",
      roleFull: "ผู้อนุมัติ (ผู้บริหาร)",
      positionLine: "ตำแหน่ง: ผู้บริหาร",
      name: notifyTo3 || DEFAULT_NOTIFY_3,
    },
  ];

  const activeSignerConfig = signerConfigs.find((s) => s.key === activeSignRole) || null;

  const handleConfirmSignature = (data: {
    signatureDataUrl: string;
    signedDate: string;
    rememberForName: boolean;
  }) => {
    if (!activeSignRole || !activeSignerConfig) return;
    setSignatures((prev) => ({
      ...prev,
      [activeSignRole]: {
        dataUrl: data.signatureDataUrl,
        signedDate: data.signedDate,
      },
    }));
    if (data.rememberForName) {
      cctvService.saveSignatureForName(activeSignerConfig.name, data.signatureDataUrl);
      setSavedSigsMap(cctvService.getSavedSignaturesByName());
    }
    setActiveSignRole(null);
    showToast(`ลงลายมือชื่อ ${activeSignerConfig.roleShort} (${activeSignerConfig.name}) เรียบร้อย ✍️`, "success");
  };

  const handleApplySavedSignature = (roleKey: keyof CCTVSignatures, name: string) => {
    const saved = savedSigsMap[name.trim()];
    if (!saved) return;
    setSignatures((prev) => ({
      ...prev,
      [roleKey]: {
        dataUrl: saved,
        signedDate: prev[roleKey]?.signedDate || reportDate,
        signedTime: prev[roleKey]?.signedTime || "",
      },
    }));
    showToast(`ใช้ลายเซ็นที่บันทึกไว้ของ ${name} เรียบร้อย`, "success");
  };

  const handleUpdateSigField = (
    roleKey: keyof CCTVSignatures,
    field: "signedDate" | "signedTime",
    value: string
  ) => {
    setSignatures((prev) => ({
      ...prev,
      [roleKey]: {
        dataUrl: prev[roleKey]?.dataUrl || "",
        signedDate: prev[roleKey]?.signedDate || "",
        signedTime: prev[roleKey]?.signedTime || "",
        [field]: value,
      },
    }));
  };

  const handleClearSignature = (roleKey: keyof CCTVSignatures) => {
    setSignatures((prev) => {
      const next = { ...prev };
      delete next[roleKey];
      return next;
    });
  };

  const handleFillAllDatesFromReport = () => {
    const targetDate = reportDate || new Date().toISOString().split("T")[0];
    setSignatures((prev) => ({
      inspector: { dataUrl: prev.inspector?.dataUrl || "", signedDate: targetDate, signedTime: prev.inspector?.signedTime || "" },
      receiver: { dataUrl: prev.receiver?.dataUrl || "", signedDate: targetDate, signedTime: prev.receiver?.signedTime || "" },
      reviewer: { dataUrl: prev.reviewer?.dataUrl || "", signedDate: targetDate, signedTime: prev.reviewer?.signedTime || "" },
      approver: { dataUrl: prev.approver?.dataUrl || "", signedDate: targetDate, signedTime: prev.approver?.signedTime || "" },
    }));
    showToast(`ลงวันที่ ${formatDateThai(targetDate)} ครบทั้ง 4 ช่องแล้ว`, "success");
  };

  const handleSyncCloud = async () => {
    setIsSyncingCloud(true);
    try {
      const res = await cctvService.syncAllLocalToCloud();
      await loadHistoryData();
      if (res.syncedCount > 0 && res.failedCount === 0) {
        showToast(`ซิงค์ประวัติขึ้น Cloud สำเร็จ ${res.syncedCount} รายการ ☁️`, "success");
      } else if (res.syncedCount > 0) {
        showToast(`ซิงค์สำเร็จ ${res.syncedCount} รายการ (ค้าง ${res.failedCount} รายการ)`, "info");
      } else if (res.failedCount > 0) {
        showToast(`ยังซิงค์ Cloud ไม่ได้: ${res.lastError || "ตรวจสอบสิทธิ์ Supabase RLS"}`, "error");
      } else {
        showToast("ข้อมูลทั้งหมดซิงค์ขึ้น Cloud ครบแล้ว", "success");
      }
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleExportHistory = () => {
    const blob = new Blob([JSON.stringify(historyList, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cctv-history-backup-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`สำรองประวัติ ${historyList.length} รายการเรียบร้อย 📥`, "success");
  };

  const handleImportHistory = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) throw new Error("รูปแบบไฟล์ไม่ถูกต้อง");
      const imported = await cctvService.importReports(parsed);
      await loadHistoryData();
      showToast(`นำเข้าประวัติสำเร็จ ${imported} รายการ 📤`, "success");
    } catch {
      showToast("ไฟล์สำรองประวัติไม่ถูกต้อง", "error");
    } finally {
      e.target.value = "";
    }
  };

  const filteredHistory = historyList.filter((item) => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (item.report_no || "").toLowerCase().includes(q) ||
      (item.report_date || "").includes(q) ||
      formatDateThai(item.report_date || "").includes(q) ||
      (item.inspector_name || "").toLowerCase().includes(q) ||
      (item.shift || "").toLowerCase().includes(q)
    );
  });

  const unsyncedCount = historyList.filter((item) => !item.synced).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-28 md:pb-16 font-sans">
      {/* Toast Alert */}
      {toastMsg && (
        <div
          className={`no-print fixed top-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl text-sm font-bold flex items-center gap-2.5 transition-all animate-bounce ${
            toastMsg.type === "success"
              ? "bg-emerald-600 text-white"
              : toastMsg.type === "error"
              ? "bg-rose-600 text-white"
              : "bg-blue-600 text-white"
          }`}
        >
          {toastMsg.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : toastMsg.type === "error" ? (
            <AlertTriangle className="w-5 h-5 shrink-0" />
          ) : (
            <Sparkles className="w-5 h-5 shrink-0" />
          )}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Top Banner (Bright & Mobile-Friendly) */}
      <header className="no-print bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs px-4 py-3">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 to-sky-500 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <Video className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black text-slate-900 leading-tight">
                ตรวจบันทึก CCTV ประจำวัน
              </h1>
              <p className="text-xs text-blue-600 font-bold">ระบบรายงานความปลอดภัย & เฝ้าระวังโรงงาน</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTelegramModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 active:bg-sky-200 text-sky-700 font-bold text-xs sm:text-sm border border-sky-200 transition-all shadow-xs"
              title="ตั้งค่าแจ้งเตือน Telegram คุณไพบูลย์"
            >
              <Send className="w-4 h-4 text-sky-600" />
              <span className="hidden sm:inline">แจ้งเตือน Telegram</span>
            </button>

            <button
              type="button"
              onClick={() => setHistoryModalOpen(true)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 font-bold text-xs sm:text-sm border border-slate-200 transition-all shadow-xs"
            >
              <History className="w-4 h-4 text-blue-600" />
              <span className="hidden sm:inline">ประวัติรายงาน</span>
              <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-xs font-black">
                {historyCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Form Content */}
      <main className="max-w-4xl mx-auto p-4 sm:p-6 space-y-5">
        {/* ===================== SECTION 1: HEADER & INSPECTION INFO ===================== */}
        <section className="no-print bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-xs sm:text-sm font-extrabold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                DAILY CCTV PATROL & MONITORING
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm text-slate-500 font-bold">เลขที่เอกสาร:</span>
              <span className="font-mono text-sm sm:text-base font-black text-blue-700 bg-blue-50 px-3 py-1 rounded-lg border border-blue-100">
                {reportNo}
              </span>
            </div>
          </div>

          {/* Grid Information */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Date */}
            <div>
              <label className="text-xs sm:text-sm font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-blue-600" />
                ประจำวันที่
              </label>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
              />
            </div>

            {/* Hour Round */}
            <div>
              <label className="text-xs sm:text-sm font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-600" />
                รอบเวลาตรวจบันทึก
              </label>
              <select
                value={reportHour}
                onChange={(e) => setReportHour(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
              >
                {hourOptions.map((h) => (
                  <option key={h} value={h}>
                    รอบเวลา {h}
                  </option>
                ))}
              </select>
            </div>

            {/* Inspector Name (Prefilled Choices) */}
            <div>
              <label className="text-xs sm:text-sm font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                <User className="w-4 h-4 text-blue-600" />
                ชื่อ รปภ. ผู้รายงาน
              </label>
              <select
                value={inspectorName}
                onChange={(e) => setInspectorName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-base font-black text-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
              >
                {DEFAULT_INSPECTORS.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
                <option value="OTHER">+ ระบุชื่อ รปภ. อื่น</option>
              </select>

              {inspectorName === "OTHER" && (
                <input
                  type="text"
                  placeholder="พิมพ์ชื่อ-นามสกุล รปภ."
                  value={customInspector}
                  onChange={(e) => setCustomInspector(e.target.value)}
                  className="mt-2 w-full bg-white border border-blue-400 rounded-xl p-2.5 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              )}
            </div>

            {/* Shift */}
            <div>
              <label className="text-xs sm:text-sm font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                <Sun className="w-4 h-4 text-amber-500" />
                กะการทำงาน
              </label>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
              >
                <option value="กะกลางคืน (19:00 - 07:00)">กะกลางคืน (19:00 - 07:00)</option>
                <option value="กะเช้า (07:00 - 19:00)">กะเช้า (07:00 - 19:00)</option>
              </select>
            </div>
          </div>

          {/* Notification Recipients (Pre-filled as requested) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 bg-sky-50/60 p-4 rounded-2xl border border-sky-100">
            <div>
              <label className="text-xs sm:text-sm font-bold text-slate-700 block mb-1 flex items-center gap-1.5">
                <Send className="w-4 h-4 text-sky-600" />
                แจ้งไปยัง (ฝ่ายบุคคล)
              </label>
              <input
                type="text"
                value={notifyTo1}
                onChange={(e) => setNotifyTo1(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="text-xs sm:text-sm font-bold text-slate-700 block mb-1 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                ผอ.ความปลอดภัย
              </label>
              <input
                type="text"
                value={notifyTo2}
                onChange={(e) => setNotifyTo2(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="text-xs sm:text-sm font-bold text-slate-700 block mb-1 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-emerald-600" />
                ผู้บริหาร (ผู้อนุมัติ)
              </label>
              <input
                type="text"
                value={notifyTo3}
                onChange={(e) => setNotifyTo3(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </section>

        {/* ===================== SECTION 2: OVERALL STATUS SUMMARY ===================== */}
        <section className="no-print bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-600" />
              สรุปภาพรวมสถานการณ์รอบนี้ (Overall Status)
            </h2>
            <span
              className={`px-3 py-1 rounded-full text-xs sm:text-sm font-extrabold flex items-center gap-1.5 border ${
                overallStatus === "ปกติ 100%"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                  : "bg-rose-50 text-rose-700 border-rose-300"
              }`}
            >
              {overallStatus === "ปกติ 100%" ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" /> ปกติ 100%
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-rose-600" /> พบเหตุผิดปกติ
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <label
              className={`flex items-center gap-3.5 p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                overallStatus === "ปกติ 100%"
                  ? "border-emerald-500 bg-emerald-50/70 shadow-sm"
                  : "border-slate-200 bg-slate-50 hover:bg-slate-100"
              }`}
            >
              <input
                type="radio"
                name="overallStatus"
                value="ปกติ 100%"
                checked={overallStatus === "ปกติ 100%"}
                onChange={() => setOverallStatus("ปกติ 100%")}
                className="w-5 h-5 text-emerald-600 accent-emerald-600"
              />
              <div>
                <span className="text-sm sm:text-base font-black text-emerald-800 block">
                  สถานการณ์ปกติ 100%
                </span>
                <span className="text-xs sm:text-sm text-slate-600 font-medium">
                  ทุกจุดตรวจภาพชัดเจน เหตุการณ์สงบเรียบร้อยดี
                </span>
              </div>
            </label>

            <label
              className={`flex items-center gap-3.5 p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                overallStatus === "พบเหตุผิดปกติ"
                  ? "border-rose-500 bg-rose-50/70 shadow-sm"
                  : "border-slate-200 bg-slate-50 hover:bg-slate-100"
              }`}
            >
              <input
                type="radio"
                name="overallStatus"
                value="พบเหตุผิดปกติ"
                checked={overallStatus === "พบเหตุผิดปกติ"}
                onChange={() => setOverallStatus("พบเหตุผิดปกติ")}
                className="w-5 h-5 text-rose-600 accent-rose-600"
              />
              <div>
                <span className="text-sm sm:text-base font-black text-rose-800 block">
                  พบเหตุผิดปกติ / ความเสี่ยง
                </span>
                <span className="text-xs sm:text-sm text-slate-600 font-medium">
                  มีจุดตรวจที่ต้องเฝ้าระวังหรือระบบกล้องขัดข้อง
                </span>
              </div>
            </label>
          </div>
        </section>

        {/* ===================== SECTION 3: CHECKPOINTS & COMPRESSED PHOTOS ===================== */}
        <section className="no-print space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
              <span className="w-3 h-5 bg-blue-600 rounded-full" />
              จุดตรวจและบันทึกภาพกล้อง CCTV ({checkpoints.length} จุด)
            </h2>
            <button
              type="button"
              onClick={addCustomCheckpoint}
              className="px-3.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs sm:text-sm border border-blue-200 flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              <span>เพิ่มจุดตรวจพิเศษ</span>
            </button>
          </div>

          <div className="space-y-4">
            {checkpoints.map((cp, idx) => (
              <div
                key={cp.id}
                className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-4 transition-all"
              >
                {/* Header of each checkpoint card */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5 flex-1 pr-2">
                    <span className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-black shrink-0">
                      {idx + 1}
                    </span>
                    {cp.id.startsWith("cp_") && idx >= 4 ? (
                      <input
                        type="text"
                        value={cp.title}
                        onChange={(e) => updateCheckpointTitle(cp.id, e.target.value)}
                        className="font-black text-sm sm:text-base text-slate-900 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 w-full max-w-sm focus:outline-none focus:bg-white"
                      />
                    ) : (
                      <h3 className="font-black text-sm sm:text-base text-slate-900">{cp.title}</h3>
                    )}
                  </div>

                  {idx >= 4 && (
                    <button
                      type="button"
                      onClick={() => removeCustomCheckpoint(cp.id)}
                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                      title="ลบจุดตรวจนี้"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Content: Photo Capture on Left, Status & Notes on Right */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Photo Capture & Preview */}
                  <div>
                    <label className="text-xs sm:text-sm font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-blue-600" />
                      ภาพถ่ายมอนิเตอร์ CCTV / Snapshot
                    </label>

                    {cp.photoUrl ? (
                      <div className="relative rounded-2xl overflow-hidden bg-slate-900 border-2 border-slate-300 shadow-inner group">
                        <img
                          src={cp.photoUrl}
                          alt={cp.title}
                          className="w-full h-48 object-cover rounded-xl"
                        />
                        {/* Compression Savings Badge */}
                        {cp.sizeKB !== undefined && (
                          <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-md text-emerald-400 text-xs font-bold border border-emerald-500/50">
                            ⚡ บีบอัดแล้ว: {cp.sizeKB} KB ({cp.savingsPercent}% เล็กลง)
                          </div>
                        )}
                        {/* Delete photo button */}
                        <button
                          type="button"
                          onClick={() => removePhoto(cp.id)}
                          className="absolute top-2 right-2 p-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-full shadow-lg transition-all"
                          title="ลบรูปภาพ"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-blue-300 hover:border-blue-500 rounded-2xl bg-blue-50/40 hover:bg-blue-50/80 cursor-pointer transition text-center h-48">
                        {compressingId === cp.id ? (
                          <div className="flex flex-col items-center gap-2">
                            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
                            <span className="text-xs font-bold text-blue-700">กำลังบีบอัดภาพความเร็วสูง...</span>
                          </div>
                        ) : (
                          <>
                            <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mb-2 shadow-xs">
                              <Camera className="w-6 h-6" />
                            </div>
                            <span className="text-sm font-extrabold text-blue-900">
                              กดเพื่อถ่ายภาพจากกล้องมือถือ
                            </span>
                            <span className="text-xs text-slate-500 mt-1 font-medium">
                              ระบบบีบอัดภาพอัตโนมัติ ไม่เปลืองเน็ต & เซฟไว
                            </span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          ref={(el) => {
                            fileInputRefs.current[cp.id] = el;
                          }}
                          onChange={(e) => handlePhotoCapture(e, cp.id)}
                        />
                      </label>
                    )}
                  </div>

                  {/* Status Toggle & Notes */}
                  <div className="flex flex-col justify-between space-y-3">
                    <div>
                      <label className="text-xs sm:text-sm font-bold text-slate-700 block mb-1.5">
                        สถานะจุดตรวจ
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => updateCheckpointStatus(cp.id, "ปกติ")}
                          className={`py-3 px-3 rounded-2xl font-black text-sm sm:text-base border-2 flex items-center justify-center gap-2 transition-all ${
                            cp.status === "ปกติ"
                              ? "bg-emerald-500 text-white border-emerald-600 shadow-md shadow-emerald-500/20"
                              : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          <CheckCircle2 className="w-5 h-5" />
                          <span>ปกติ</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => updateCheckpointStatus(cp.id, "ผิดปกติ")}
                          className={`py-3 px-3 rounded-2xl font-black text-sm sm:text-base border-2 flex items-center justify-center gap-2 transition-all ${
                            cp.status === "ผิดปกติ"
                              ? "bg-rose-500 text-white border-rose-600 shadow-md shadow-rose-500/20"
                              : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          <AlertTriangle className="w-5 h-5" />
                          <span>พบปัญหา</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs sm:text-sm font-bold text-slate-700 block mb-1.5">
                        ข้อสังเกต / รายละเอียดเหตุการณ์
                      </label>
                      <input
                        type="text"
                        placeholder="ระบุเหตุการณ์ คราบสิ่งกีดขวาง หรือสภาพแวดล้อม..."
                        value={cp.notes}
                        onChange={(e) => updateCheckpointNotes(cp.id, e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm sm:text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ===================== SECTION 4: GENERAL REMARKS ===================== */}
        <section className="no-print bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-2">
          <label className="text-sm sm:text-base font-black text-slate-800 block flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600" />
            หมายเหตุเพิ่มเติม / ข้อเสนอแนะถึงผู้บริหาร & ผอ.ฝ่ายความปลอดภัย
          </label>
          <textarea
            rows={3}
            placeholder="ระบุสภาพอากาศ การประสานงานกับหน่วยงานภายนอก หรือความผิดปกติอื่นๆ ที่ควรเฝ้าระวัง..."
            value={generalRemarks}
            onChange={(e) => setGeneralRemarks(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-sm sm:text-base font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white leading-relaxed"
          />
        </section>

        {/* ===================== SECTION 5: DIGITAL SIGNATURES & DATES (4 PARTIES) ===================== */}
        <section className="no-print bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
              <PenTool className="w-5 h-5 text-blue-600" />
              <span>ลงลายมือชื่อและวันที่ (เซ็นบนหน้าจอได้ทันที)</span>
            </h2>
            <button
              type="button"
              onClick={handleFillAllDatesFromReport}
              className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs sm:text-sm border border-blue-200 flex items-center gap-1.5 transition-colors"
            >
              <Calendar className="w-4 h-4" />
              <span>ลงวันที่รายงานให้ครบทั้ง 4 ช่อง</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {signerConfigs.map((cfg) => {
              const entry = signatures[cfg.key];
              const hasSig = Boolean(entry?.dataUrl);
              const savedSig = savedSigsMap[cfg.name.trim()];
              return (
                <div
                  key={cfg.key}
                  className={`rounded-2xl p-4 border-2 transition-all space-y-3 ${
                    hasSig
                      ? "border-blue-300 bg-blue-50/30"
                      : "border-slate-200 bg-slate-50/60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-extrabold text-blue-700 bg-blue-100 px-2.5 py-0.5 rounded-full">
                        {cfg.roleFull}
                      </span>
                      <p className="text-sm sm:text-base font-black text-slate-900 mt-1">
                        {cfg.name}
                      </p>
                    </div>
                    {hasSig && (
                      <button
                        type="button"
                        onClick={() => handleClearSignature(cfg.key)}
                        className="text-xs font-bold text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-lg"
                        title="ล้างลายเซ็นช่องนี้"
                      >
                        ล้าง
                      </button>
                    )}
                  </div>

                  {/* Signature Preview / Click-to-Sign Box */}
                  <button
                    type="button"
                    onClick={() => setActiveSignRole(cfg.key)}
                    className={`w-full h-24 rounded-xl border-2 border-dashed flex items-center justify-center overflow-hidden transition-all ${
                      hasSig
                        ? "border-blue-300 bg-white hover:border-blue-500"
                        : "border-slate-300 bg-white hover:border-blue-400 hover:bg-blue-50/40"
                    }`}
                  >
                    {hasSig ? (
                      <img
                        src={entry!.dataUrl}
                        alt={`ลายเซ็น ${cfg.name}`}
                        className="max-h-20 max-w-full object-contain px-2"
                      />
                    ) : (
                      <span className="flex items-center gap-2 text-sm font-extrabold text-blue-600">
                        <PenTool className="w-4 h-4" />
                        <span>กดเพื่อเซ็นชื่อ ({cfg.roleShort})</span>
                      </span>
                    )}
                  </button>

                  {/* Quick buttons */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveSignRole(cfg.key)}
                      className="flex-1 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      <span>{hasSig ? "เซ็นใหม่" : "เซ็นชื่อ"}</span>
                    </button>
                    {savedSig && !hasSig && (
                      <button
                        type="button"
                        onClick={() => handleApplySavedSignature(cfg.key, cfg.name)}
                        className="py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 text-xs font-extrabold flex items-center gap-1"
                      >
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        <span>ใช้ลายเซ็นที่จำไว้</span>
                      </button>
                    )}
                  </div>

                  {/* Date row */}
                  <div className="pt-1">
                    <label className="text-[11px] font-bold text-slate-600 block mb-0.5">
                      วันที่ลงนาม
                    </label>
                    <input
                      type="date"
                      value={entry?.signedDate || ""}
                      onChange={(e) => handleUpdateSigField(cfg.key, "signedDate", e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ===================== PRINTABLE A4 ISO SAFETY FORMAT ===================== */}
        <div id="printableArea" className="print-only font-sans text-black">
          {/* Print Header */}
          <div className="flex justify-between items-center border-b-2 border-black pb-2 mb-2">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 border-2 border-black rounded-lg flex items-center justify-center font-black text-lg bg-slate-100">
                CCTV
              </div>
              <div>
                <h1 className="text-sm font-black uppercase leading-tight">
                  รายงานการเฝ้าระวังและตรวจสอบกล้องวงจรปิดประจำวัน
                </h1>
                <p className="text-[7.5pt] text-slate-700 font-bold uppercase leading-none">
                  DAILY CCTV PATROL & MONITORING REPORT (SAFETY & SECURITY DEPT.)
                </p>
              </div>
            </div>
            <div className="text-right border border-black px-2.5 py-1 text-[8pt] rounded leading-tight bg-slate-50">
              <p>
                <strong>เลขที่รายงาน:</strong>{" "}
                <span className="font-mono font-bold">{reportNo}</span>
              </p>
              <p>
                <strong>วันที่:</strong> {formatDateThai(reportDate)} | <strong>เวลา:</strong> {reportHour}
              </p>
            </div>
          </div>

          {/* Metadata bar */}
          <div className="bg-slate-100 px-2.5 py-1.5 border border-black text-[8.5pt] grid grid-cols-3 gap-2 mb-2 leading-tight">
            <p>
              <strong>ผู้รายงาน (รปภ.):</strong> {effectiveInspector}
            </p>
            <p>
              <strong>กะการทำงาน:</strong> {shift}
            </p>
            <p>
              <strong>สรุปภาพรวม:</strong>{" "}
              <span className={`font-black ${overallStatus === "ปกติ 100%" ? "text-emerald-700" : "text-rose-700"}`}>
                {overallStatus}
              </span>
            </p>
          </div>

          <div className="bg-slate-50 px-2.5 py-1 border border-black text-[8pt] grid grid-cols-3 gap-2 mb-2 leading-tight">
            <p>
              <strong>แจ้งไปยัง:</strong> {notifyTo1} (ฝ่ายบุคคล)
            </p>
            <p>
              <strong>ผอ.ความปลอดภัย:</strong> {notifyTo2}
            </p>
            <p>
              <strong>ผู้บริหาร:</strong> {notifyTo3}
            </p>
          </div>

          {/* Checkpoints Table */}
          <table className="w-full border-collapse border border-black text-[8pt] mb-2">
            <thead>
              <tr className="bg-slate-100 text-center font-bold">
                <th className="border border-black p-1 w-[6%]">ลำดับ</th>
                <th className="border border-black p-1 w-[26%]">จุดตรวจกล้องวงจรปิด</th>
                <th className="border border-black p-1 w-[32%]">ภาพถ่ายมอนิเตอร์ CCTV</th>
                <th className="border border-black p-1 w-[12%]">สถานะ</th>
                <th className="border border-black p-1 w-[24%]">ข้อสังเกต / รายละเอียด</th>
              </tr>
            </thead>
            <tbody>
              {checkpoints.map((cp) => (
                <tr key={cp.id} className="align-middle">
                  <td className="border border-black p-1 text-center font-bold">{cp.index}</td>
                  <td className="border border-black p-1 font-bold">{cp.title}</td>
                  <td className="border border-black p-1 text-center">
                    {cp.photoUrl ? (
                      <img
                        src={cp.photoUrl}
                        alt={cp.title}
                        className="w-[45mm] h-[25mm] object-cover mx-auto border border-slate-400 block"
                        loading="eager"
                      />
                    ) : (
                      <span className="text-slate-400 italic text-[7pt]">- ไม่มีภาพถ่ายแนบ -</span>
                    )}
                  </td>
                  <td
                    className={`border border-black p-1 text-center font-black ${
                      cp.status === "ปกติ" ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {cp.status}
                  </td>
                  <td className="border border-black p-1 text-[7.5pt] align-top">{cp.notes || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Remarks */}
          <div className="border border-black p-2 text-[8pt] mb-3 bg-slate-50 leading-tight">
            <strong>หมายเหตุเพิ่มเติม / ข้อเสนอแนะ:</strong>
            <span className="ml-1">{generalRemarks || "-"}</span>
          </div>

          {/* Signature Blocks (4 Parties: Inspector, HR, Safety Director, Executive) */}
          <div className="mt-4 pt-2 border-t border-black grid grid-cols-4 gap-2 text-[7.5pt] text-center leading-tight">
            {signerConfigs.map((cfg) => {
              const entry = signatures[cfg.key];
              const dt = formatShortThaiDateParts(entry?.signedDate);
              return (
                <div key={cfg.key} className="space-y-2.5">
                  <div className="relative pt-5">
                    {entry?.dataUrl && (
                      <img
                        src={entry.dataUrl}
                        alt={`ลายเซ็น ${cfg.name}`}
                        className="h-9 max-w-[34mm] object-contain mx-auto absolute left-1/2 -translate-x-1/2 -top-1 pointer-events-none"
                      />
                    )}
                    <p>ลงชื่อ .......................................... {cfg.roleShort}</p>
                  </div>
                  <p>( {cfg.name} )</p>
                  <p>{cfg.positionLine}</p>
                  <p>
                    วันที่{" "}
                    {dt ? (
                      <span className="font-bold text-blue-800">
                        {dt.dd} / {dt.mm} / {dt.yy}
                      </span>
                    ) : (
                      "......./......./..........."
                    )}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* ===================== STICKY BOTTOM ACTION BAR (MOBILE OPTIMIZED) ===================== */}
      <div className="no-print fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200 p-3 z-30 shadow-lg">
        <div className="max-w-4xl mx-auto grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-3">
          {/* Save Button */}
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 py-3 px-3 rounded-2xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-extrabold text-xs sm:text-sm shadow-md shadow-blue-500/25 transition-all disabled:opacity-50"
          >
            <Save className="w-5 h-5 shrink-0" />
            <span>{isSaving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}</span>
          </button>

          {/* Print PDF Button */}
          <button
            type="button"
            onClick={handlePrint}
            className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 py-3 px-3 rounded-2xl bg-slate-900 hover:bg-slate-800 active:bg-black text-white font-extrabold text-xs sm:text-sm shadow-md transition-all"
          >
            <Printer className="w-5 h-5 shrink-0 text-sky-400" />
            <span>พิมพ์ A4 (PDF)</span>
          </button>

          {/* New / Reset Button */}
          <button
            type="button"
            onClick={handleReset}
            className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 py-3 px-3 rounded-2xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 font-extrabold text-xs sm:text-sm border border-slate-200 transition-all"
          >
            <RotateCcw className="w-5 h-5 shrink-0 text-slate-500" />
            <span>สร้างใหม่</span>
          </button>

          {/* View History Button (Desktop and sm+) */}
          <button
            type="button"
            onClick={() => setHistoryModalOpen(true)}
            className="hidden sm:flex items-center justify-center gap-2 py-3 px-3 rounded-2xl bg-sky-50 hover:bg-sky-100 text-sky-700 font-extrabold text-xs sm:text-sm border border-sky-200 transition-all"
          >
            <History className="w-5 h-5 shrink-0" />
            <span>ดูประวัติ ({historyCount})</span>
          </button>
        </div>
      </div>

      {/* ===================== HISTORY MODAL ===================== */}
      {historyModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3 bg-slate-50">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <History className="w-5 h-5 text-blue-600" />
                  <h3 className="font-black text-base sm:text-lg text-slate-900">
                    ประวัติรายงาน CCTV ย้อนหลัง ({historyList.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-200 text-slate-600 hover:bg-slate-300 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="🔍 ค้นหาเลขที่รายงาน, วันที่ หรือชื่อ รปภ..."
                  className="flex-1 min-w-[180px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {unsyncedCount > 0 && (
                  <button
                    type="button"
                    disabled={isSyncingCloud}
                    onClick={handleSyncCloud}
                    className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold disabled:opacity-50"
                  >
                    {isSyncingCloud ? "กำลังซิงค์..." : `☁️ ซิงค์ Cloud (${unsyncedCount})`}
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 flex-1 text-sm">
              {filteredHistory.length === 0 ? (
                <div className="text-center py-12 text-slate-400">
                  {historyList.length === 0
                    ? "ยังไม่มีประวัติรายงานที่บันทึก"
                    : "ไม่พบรายงานที่ตรงกับคำค้นหา"}
                </div>
              ) : (
                filteredHistory.map((item) => {
                  const sigCount = item.signatures
                    ? Object.values(item.signatures).filter((s) => s && s.dataUrl).length
                    : 0;
                  const photoCount = item.checkpoints
                    ? item.checkpoints.filter((cp) => cp.photoUrl).length
                    : 0;
                  return (
                    <div
                      key={item.report_no}
                      className="p-4 rounded-2xl border border-slate-200 hover:border-blue-400 bg-white hover:bg-blue-50/30 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-black text-blue-700 text-sm">
                            {item.report_no}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-black ${
                              item.overall_status === "ปกติ 100%"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {item.overall_status}
                          </span>
                          {item.synced ? (
                            <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              ☁️ Cloud
                            </span>
                          ) : (
                            <span className="text-[10px] text-blue-700 font-bold bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                              💾 ในเครื่อง
                            </span>
                          )}
                          {sigCount > 0 && (
                            <span className="text-[10px] text-indigo-700 font-bold bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                              ✍️ เซ็น {sigCount}/4
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 font-bold mt-1">
                          📅 {formatDateThai(item.report_date)} ({item.report_hour}) | รปภ:{" "}
                          {item.inspector_name} ({item.shift})
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          📷 {photoCount}/{item.checkpoints?.length || 0} ภาพ | แจ้ง: {item.notify_to_1}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto">
                        <button
                          type="button"
                          onClick={() => handleLoadRecord(item)}
                          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition-colors"
                        >
                          โหลดดู / พิมพ์
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (confirm(`ต้องการลบรายงาน ${item.report_no} ใช่หรือไม่?`)) {
                              await cctvService.deleteReport(item.report_no);
                              await loadHistoryData();
                              showToast("ลบรายงานเรียบร้อย", "info");
                            }
                          }}
                          className="p-1.5 rounded-xl text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                          title="ลบรายงาน"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3.5 border-t border-slate-100 bg-slate-50 flex flex-wrap justify-between items-center gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportHistory}
                  disabled={historyList.length === 0}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold disabled:opacity-40"
                >
                  📥 สำรองไฟล์ (.json)
                </button>
                <label className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold cursor-pointer">
                  📤 นำเข้าประวัติ
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportHistory}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    if (confirm("ต้องการลบประวัติที่เก็บในเครื่องทั้งหมดหรือไม่?")) {
                      await cctvService.clearLocalHistory();
                      await loadHistoryData();
                      showToast("ลบประวัติในเครื่องเรียบร้อย", "info");
                    }
                  }}
                  className="text-rose-600 hover:text-rose-700 text-xs font-bold px-2 py-1"
                >
                  ล้างทั้งหมด
                </button>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold transition-colors"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== SIGNATURE PAD MODAL ===================== */}
      <SignaturePadModal
        isOpen={Boolean(activeSignRole && activeSignerConfig)}
        roleLabel={activeSignerConfig?.roleFull || ""}
        signerName={activeSignerConfig?.name || ""}
        initialSignature={activeSignRole ? signatures[activeSignRole]?.dataUrl : ""}
        initialDate={activeSignRole ? signatures[activeSignRole]?.signedDate : ""}
        defaultReportDate={reportDate}
        savedSignatureForName={
          activeSignerConfig ? savedSigsMap[activeSignerConfig.name.trim()] : undefined
        }
        onClose={() => setActiveSignRole(null)}
        onConfirm={handleConfirmSignature}
      />

      {/* ===================== TELEGRAM SETTINGS MODAL ===================== */}
      {telegramModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-sky-50/70">
              <div className="flex items-center gap-2">
                <Send className="w-5 h-5 text-sky-600" />
                <h3 className="font-black text-base sm:text-lg text-slate-900">
                  ตั้งค่าแจ้งเตือน Telegram (คุณไพบูลย์)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTelegramModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-200 text-slate-600 hover:bg-slate-300 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-900 leading-relaxed">
                💡 <strong>วิธีเชื่อมต่อ Telegram เพื่อรับรายงาน CCTV:</strong>
                <ol className="list-decimal pl-4 mt-1.5 space-y-1">
                  <li>รับ <strong>Bot Token</strong> จากบอททางการของ Telegram ที่ <a href="https://t.me/BotFather" target="_blank" rel="noreferrer" className="underline font-bold text-blue-700">@BotFather</a></li>
                  <li>ดู <strong>Chat ID</strong> ของคุณไพบูลย์ หรือกลุ่ม ผ่าน <a href="https://t.me/userinfobot" target="_blank" rel="noreferrer" className="underline font-bold text-blue-700">@userinfobot</a></li>
                  <li>กรอก Token และ Chat ID ด้านล่าง แล้วกดปุ่มทดสอบส่งข้อความได้ทันที</li>
                </ol>
              </div>

              <div>
                <label className="text-xs sm:text-sm font-bold text-slate-700 block mb-1">
                  Telegram Bot Token
                </label>
                <input
                  type="password"
                  placeholder="เช่น 123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ"
                  value={telegramConfig.botToken}
                  onChange={(e) =>
                    setTelegramConfig((prev) => ({ ...prev, botToken: e.target.value.trim() }))
                  }
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="text-xs sm:text-sm font-bold text-slate-700 block mb-1">
                  Telegram Chat ID (ของคุณไพบูลย์ หรือกลุ่ม)
                </label>
                <input
                  type="text"
                  placeholder="เช่น 123456789 หรือ -100xxxxxxxxx"
                  value={telegramConfig.chatId}
                  onChange={(e) =>
                    setTelegramConfig((prev) => ({ ...prev, chatId: e.target.value.trim() }))
                  }
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-xs sm:text-sm font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={telegramConfig.enabled}
                    onChange={(e) =>
                      setTelegramConfig((prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                    className="w-4 h-4 rounded text-blue-600 focus:ring-0"
                  />
                  <span>เปิดส่งแจ้งเตือน Telegram อัตโนมัติเมื่อกด "บันทึกข้อมูล"</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs sm:text-sm font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={telegramConfig.sendPhotos}
                    onChange={(e) =>
                      setTelegramConfig((prev) => ({ ...prev, sendPhotos: e.target.checked }))
                    }
                    className="w-4 h-4 rounded text-blue-600 focus:ring-0"
                  />
                  <span>แนบรูปภาพจุดตรวจ CCTV ส่งเข้าไปในแชทด้วย</span>
                </label>
              </div>

              <div className="pt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={isTestingTg || !telegramConfig.botToken || !telegramConfig.chatId}
                  onClick={async () => {
                    setIsTestingTg(true);
                    try {
                      const res = await telegramService.testConnection(
                        telegramConfig.botToken,
                        telegramConfig.chatId
                      );
                      if (res.success) {
                        showToast("ส่งข้อความทดสอบเข้า Telegram คุณไพบูลย์ สำเร็จ! ✅", "success");
                      } else {
                        showToast(`ทดสอบไม่สำเร็จ: ${res.message}`, "error");
                      }
                    } catch {
                      showToast("เกิดข้อผิดพลาดในการเชื่อมต่อ", "error");
                    } finally {
                      setIsTestingTg(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs disabled:opacity-50 transition-colors"
                >
                  {isTestingTg ? "กำลังส่งทดสอบ..." : "🔔 ทดสอบส่งข้อความ"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    telegramService.saveConfig(telegramConfig);
                    setTelegramModalOpen(false);
                    showToast("บันทึกการตั้งค่า Telegram เรียบร้อยแล้ว", "success");
                  }}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-md transition-all"
                >
                  บันทึกการตั้งค่า
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
