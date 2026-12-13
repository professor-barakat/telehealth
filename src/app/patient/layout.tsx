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

const navItems: NavItem[] = [
  {
    label: "Dashboard",
    labelAr: "لوحة التحكم",
    href: "/patient/dashboard",
    icon: <LayoutDashboard className="w-4 h-4" />,
  },
  {
    label: "Book Appointment",
    labelAr: "حجز موعد",
    href: "/patient/appointments",
    icon: <CalendarPlus className="w-4 h-4" />,
  },
  {
    label: "Intake Form",
    labelAr: "نموذج الشكوى",
    href: "/patient/intake",
    icon: <ClipboardList className="w-4 h-4" />,
  },
  {
    label: "Documents",
    labelAr: "المستندات",
    href: "/patient/documents",
    icon: <FileText className="w-4 h-4" />,
  },
  {
    label: "Lab Tests",
    labelAr: "التحاليل",
    href: "/patient/labs",
    icon: <FlaskConical className="w-4 h-4" />,
  },
  {
    label: "Video Call",
    labelAr: "مكالمة فيديو",
    href: "/patient/consultation",
    icon: <Video className="w-4 h-4" />,
  },
  {
    label: "Medical History",
    labelAr: "السجل الطبي",
    href: "/patient/history",
    icon: <History className="w-4 h-4" />,
  },
  {
    label: "AI Assistant",
    labelAr: "المساعد الذكي",
    href: "/patient/assistant",
    icon: <MessageCircleHeart className="w-4 h-4" />,
  },
  {
    label: "Settings",
    labelAr: "الإعدادات",
    href: "/patient/settings",
    icon: <Settings className="w-4 h-4" />,
  },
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
