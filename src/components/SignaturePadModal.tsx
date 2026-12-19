"use client";

import React, { useRef, useState, useEffect } from "react";
import { X, Eraser, CheckCircle2, Calendar, Clock, PenTool, BookmarkCheck } from "lucide-react";

interface SignaturePadModalProps {
  isOpen: boolean;
  roleLabel: string;
  signerName: string;
  initialSignature?: string;
  initialDate?: string;
  initialTime?: string;
  defaultReportDate: string;
  savedSignatureForName?: string;
  onClose: () => void;
  onConfirm: (data: {
    signatureDataUrl: string;
    signedDate: string;
    signedTime: string;
    rememberForName: boolean;
  }) => void;
}

export default function SignaturePadModal({
  isOpen,
  roleLabel,
  signerName,
  initialSignature = "",
  initialDate = "",
  initialTime = "",
  defaultReportDate,
  savedSignatureForName,
  onClose,
  onConfirm,
}: SignaturePadModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [hasInk, setHasInk] = useState(false);
  const [signedDate, setSignedDate] = useState("");
  const [signedTime, setSignedTime] = useState("");
  const [rememberForName, setRememberForName] = useState(true);
  const [inkColor, setInkColor] = useState<"#1e3a8a" | "#1d4ed8" | "#0f172a">("#1d4ed8");

  useEffect(() => {
    if (!isOpen) return;
    const now = new Date();
    const nowTime =
      now.getHours().toString().padStart(2, "0") +
      ":" +
      now.getMinutes().toString().padStart(2, "0");

    setSignedDate(initialDate || defaultReportDate || now.toISOString().split("T")[0]);
    setSignedTime(initialTime || nowTime);
    setHasInk(Boolean(initialSignature));

    // Setup high-DPI canvas on next frame
    const timer = setTimeout(() => {
      initCanvas(initialSignature);
    }, 30);

    return () => clearTimeout(timer);
  }, [isOpen, initialSignature, initialDate, initialTime, defaultReportDate]);

  const initCanvas = (existingDataUrl?: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(window.devicePixelRatio || 1, 2);
    const width = Math.max(rect.width, 300);
    const height = Math.max(rect.height, 180);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = inkColor;

    if (existingDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, width, height);
        setHasInk(true);
      };
      img.src = existingDataUrl;
    }
  };

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pt = getPoint(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;

    ctx.strokeStyle = inkColor;
    ctx.fillStyle = inkColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Draw dot on tap
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.3, 0, Math.PI * 2);
    ctx.fill();
    setHasInk(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx || !lastPointRef.current) return;

    const pt = getPoint(e);
    const prev = lastPointRef.current;
    const midX = (prev.x + pt.x) / 2;
    const midY = (prev.y + pt.y) / 2;

    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    setHasInk(false);
  };

  const handleLoadSaved = () => {
    if (!savedSignatureForName) return;
    initCanvas(savedSignatureForName);
  };

  const handleUseNow = () => {
    const now = new Date();
    setSignedDate(now.toISOString().split("T")[0]);
    setSignedTime(
      now.getHours().toString().padStart(2, "0") +
        ":" +
        now.getMinutes().toString().padStart(2, "0")
    );
  };

  const handleSaveSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInk) return;
    const dataUrl = canvas.toDataURL("image/png");
    onConfirm({
      signatureDataUrl: dataUrl,
      signedDate,
      signedTime,
      rememberForName,
    });
  };

  if (!isOpen) return null;

  return (
    <div className="no-print fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-blue-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <PenTool className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-base text-slate-900 leading-tight">
                ลงลายมือชื่อ — {roleLabel}
              </h3>
              <p className="text-xs font-bold text-blue-700">{signerName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-200 text-slate-600 hover:bg-slate-300 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Quick Saved Signature Button */}
          {savedSignatureForName && (
            <button
              type="button"
              onClick={handleLoadSaved}
              className="w-full py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors"
            >
              <BookmarkCheck className="w-4 h-4 text-emerald-600" />
              <span>⚡ ดึงลายเซ็นที่บันทึกไว้ของ &quot;{signerName}&quot; มาใช้</span>
            </button>
          )}

          {/* Ink Color + Clear */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
              <span>สีหมึก:</span>
              <button
                type="button"
                onClick={() => setInkColor("#1d4ed8")}
                className={`w-6 h-6 rounded-full bg-blue-700 border-2 ${
                  inkColor === "#1d4ed8" ? "border-amber-400 scale-110" : "border-white shadow-xs"
                }`}
                title="ปากกาน้ำเงินสด"
              />
              <button
                type="button"
                onClick={() => setInkColor("#1e3a8a")}
                className={`w-6 h-6 rounded-full bg-blue-950 border-2 ${
                  inkColor === "#1e3a8a" ? "border-amber-400 scale-110" : "border-white shadow-xs"
                }`}
                title="ปากกาน้ำเงินเข้ม"
              />
              <button
                type="button"
                onClick={() => setInkColor("#0f172a")}
                className={`w-6 h-6 rounded-full bg-slate-900 border-2 ${
                  inkColor === "#0f172a" ? "border-amber-400 scale-110" : "border-white shadow-xs"
                }`}
                title="ปากกาสีดำ"
              />
            </div>

            <button
              type="button"
              onClick={handleClear}
              className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold border border-rose-200 flex items-center gap-1.5"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>ล้างเซ็นใหม่</span>
            </button>
          </div>

          {/* Drawing Canvas */}
          <div className="relative rounded-2xl border-2 border-dashed border-blue-300 bg-slate-50 overflow-hidden">
            {!hasInk && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-400">
                <PenTool className="w-6 h-6 mb-1 opacity-50" />
                <span className="text-xs sm:text-sm font-bold">
                  ใช้นิ้วหรือเมาส์เซ็นชื่อลงในกรอบนี้
                </span>
              </div>
            )}
            {/* Baseline guide */}
            <div className="pointer-events-none absolute left-6 right-6 bottom-8 border-b border-dotted border-slate-300" />
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-48 sm:h-52 touch-none cursor-crosshair block"
            />
          </div>

          {/* Date & Time Inputs */}
          <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
            <div>
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1 mb-1">
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                วันที่ลงนาม
              </label>
              <input
                type="date"
                value={signedDate}
                onChange={(e) => setSignedDate(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-2 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1 mb-1">
                <Clock className="w-3.5 h-3.5 text-blue-600" />
                เวลา (ไม่บังคับ)
              </label>
              <div className="flex gap-1.5">
                <input
                  type="time"
                  value={signedTime}
                  onChange={(e) => setSignedTime(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-2 py-2 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="col-span-2 flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberForName}
                  onChange={(e) => setRememberForName(e.target.checked)}
                  className="w-4 h-4 rounded accent-blue-600"
                />
                <span>จำลายเซ็นนี้ไว้ใช้ครั้งต่อไปในเครื่องนี้</span>
              </label>

              <button
                type="button"
                onClick={handleUseNow}
                className="text-xs font-extrabold text-blue-600 hover:underline shrink-0"
              >
                ใช้เวลาตอนนี้
              </button>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={!hasInk}
              onClick={handleSaveSignature}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm shadow-md flex items-center gap-1.5 disabled:opacity-40 transition-all"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>ยืนยันลายเซ็น</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
