import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ระบบรายงานการเฝ้าระวังกล้องวงจรปิดประจำวัน (Daily CCTV Monitoring Report)",
  description: "ระบบบันทึกภาพและตรวจสอบ CCTV ประจำวัน ฝ่ายความปลอดภัย อาชีวอนามัย และสิ่งแวดล้อม",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="th">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
      </head>
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
