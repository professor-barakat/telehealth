"use client";

import React from "react";
import { AppShell, NavItem } from "@/components/shared/AppShell";
import {
  Calendar,
  Users,
  FileText,
  Video,
  ClipboardCheck,
  Pill,
  CalendarCheck,
  Settings,
  FlaskConical,
} from "lucide-react";

// Menu names and order from the doctor screens (DocNav): today, pre-visit summary, current visit,
// drafts to review, patient files; then the rest of the doctor's tools.
const navItems: NavItem[] = [
  { label: "Today's appointments", labelAr: "مواعيد اليوم", href: "/doctor/dashboard", icon: <Calendar className="w-4 h-4" /> },
  { label: "Pre-visit summary", labelAr: "ملخص قبل الكشف", href: "/doctor/brief", icon: <FileText className="w-4 h-4" /> },
  { label: "Current visit", labelAr: "الكشف الحالي", href: "/doctor/consultation", icon: <Video className="w-4 h-4" /> },
  { label: "Drafts to review", labelAr: "مسودات للمراجعة", href: "/doctor/soap", icon: <ClipboardCheck className="w-4 h-4" /> },
  { label: "Patient files", labelAr: "ملفات المرضى", href: "/doctor/patients", icon: <Users className="w-4 h-4" /> },
  { label: "Prescriptions", labelAr: "الروشتات", href: "/doctor/prescription", icon: <Pill className="w-4 h-4" /> },
  { label: "Lab orders", labelAr: "طلبات التحاليل", href: "/doctor/labs", icon: <FlaskConical className="w-4 h-4" /> },
  { label: "Follow-ups", labelAr: "المتابعات", href: "/doctor/follow-up", icon: <CalendarCheck className="w-4 h-4" /> },
  { label: "Settings", labelAr: "الإعدادات", href: "/doctor/settings", icon: <Settings className="w-4 h-4" /> },
];

export default function DoctorLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell
      portalName="Doctor Portal"
      portalNameAr="بوابة الطبيب"
      portalColor="blue"
      navItems={navItems}
      // Phone tab bar of the doctor mobile screens (DocTabs): today, drafts, patients.
      tabHrefs={["/doctor/dashboard", "/doctor/soap", "/doctor/patients"]}
    >
      {children}
    </AppShell>
  );
}
