"use client";

import React from "react";
import {
  LayoutDashboard,
  CalendarPlus,
  ClipboardList,
  FileText,
  Video,
  History,
  Settings,
  MessageCircleHeart,
  FlaskConical,
} from "lucide-react";
import { AppShell, NavItem } from "@/components/shared/AppShell";

// Tab names from the patient screens (PatientTabs): home, my appointments, labs, my file.
const navItems: NavItem[] = [
  { label: "Home", labelAr: "الرئيسية", href: "/patient/dashboard", icon: <LayoutDashboard className="w-4 h-4" /> },
  { label: "My appointments", labelAr: "مواعيدي", href: "/patient/appointments", icon: <CalendarPlus className="w-4 h-4" /> },
  { label: "Lab tests", labelAr: "التحاليل", href: "/patient/labs", icon: <FlaskConical className="w-4 h-4" /> },
  { label: "My file", labelAr: "ملفي", href: "/patient/history", icon: <History className="w-4 h-4" /> },
  { label: "Smart assistant", labelAr: "المساعد الذكي", href: "/patient/intake", icon: <ClipboardList className="w-4 h-4" /> },
  { label: "Video visit", labelAr: "الكشف بالفيديو", href: "/patient/consultation", icon: <Video className="w-4 h-4" /> },
  { label: "Uploaded files", labelAr: "ملفاتي المرفوعة", href: "/patient/documents", icon: <FileText className="w-4 h-4" /> },
  { label: "Ask about my treatment", labelAr: "اسأل عن علاجك", href: "/patient/assistant", icon: <MessageCircleHeart className="w-4 h-4" /> },
  { label: "Settings", labelAr: "الإعدادات", href: "/patient/settings", icon: <Settings className="w-4 h-4" /> },
];

export default function PatientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AppShell
      portalName="Patient App"
      portalNameAr="تطبيق المريض"
      portalColor="emerald"
      navItems={navItems}
    >
      {children}
    </AppShell>
  );
}
