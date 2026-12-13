import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TeleHealth Platform — Phase 2",
  description: "AI-Assisted Telehealth Platform (Patient, Doctor, Admin)",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
