-- ====================================================================
-- CCTV Daily Monitoring & Security Patrol System
-- Supabase Schema for cctv_monitoring_logs
-- รันสคริปต์นี้ใน Supabase SQL Editor เพื่อสร้างตารางสำหรับเก็บรายงาน CCTV
-- ====================================================================

CREATE TABLE IF NOT EXISTS "cctv_monitoring_logs" (
    "id" serial PRIMARY KEY NOT NULL,
    "report_no" text NOT NULL UNIQUE,
    "report_date" date NOT NULL,
    "report_hour" text NOT NULL,
    "inspector_name" text NOT NULL,
    "shift" text NOT NULL,
    "notify_to_1" text DEFAULT 'ณิชาพัฒน์ พรหมทา',
    "notify_to_2" text DEFAULT 'ไพบูลย์ ทองเจิม',
    "overall_status" text NOT NULL,
    "checkpoints" jsonb NOT NULL,
    "general_remarks" text,
    "signatures" jsonb,
    "created_at" timestamp with time zone DEFAULT now()
);

-- กรณีสร้างตารางไว้แล้ว ให้รันคำสั่งด้านล่างเพื่อเพิ่มคอลัมน์เก็บลายเซ็นบน Cloud
ALTER TABLE "cctv_monitoring_logs" ADD COLUMN IF NOT EXISTS "signatures" jsonb;

-- สร้าง Index เพื่อให้ค้นหาตามวันที่และเลขที่รายงานได้เร็วที่สุด
CREATE INDEX IF NOT EXISTS "idx_cctv_report_no" ON "cctv_monitoring_logs" ("report_no");
CREATE INDEX IF NOT EXISTS "idx_cctv_report_date" ON "cctv_monitoring_logs" ("report_date");

-- ปิด Row Level Security (RLS) เพื่อให้อ่านเขียนได้เสถียร
ALTER TABLE "cctv_monitoring_logs" DISABLE ROW LEVEL SECURITY;
