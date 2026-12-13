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

const navItems: NavItem[] = [
  {
    label: "Schedule",
    labelAr: "الجدول الزمني",
    href: "/doctor/dashboard",
    icon: <Calendar className="w-4 h-4" />,
  },
  {
    label: "Patient Record",
    labelAr: "سجل المريض",
    href: "/doctor/patients",
    icon: <Users className="w-4 h-4" />,
  },
  {
    label: "Pre-Visit Brief",
    labelAr: "ملخص ما قبل الزيارة",
    href: "/doctor/brief",
    icon: <FileText className="w-4 h-4" />,
    badge: 2,
  },
  {
    label: "Video Call",
    labelAr: "مكالمة فيديو",
    href: "/doctor/consultation",
    icon: <Video className="w-4 h-4" />,
  },
  {
    label: "SOAP Drafts",
    labelAr: "مسودات SOAP",
    href: "/doctor/soap",
    icon: <ClipboardCheck className="w-4 h-4" />,
    badge: 1,
  },
  {
    label: "Prescriptions",
    labelAr: "الوصفات الطبية",
    href: "/doctor/prescription",
    icon: <Pill className="w-4 h-4" />,
  },
  {
    label: "Lab Orders",
    labelAr: "طلبات التحاليل",
    href: "/doctor/labs",
    icon: <FlaskConical className="w-4 h-4" />,
  },
  {
    label: "Follow-ups",
    labelAr: "المتابعات",
    href: "/doctor/follow-up",
    icon: <CalendarCheck className="w-4 h-4" />,
  },
  {
    label: "Settings",
    labelAr: "الإعدادات",
    href: "/doctor/settings",
    icon: <Settings className="w-4 h-4" />,
  },
];

export default function DoctorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AppShell
      portalName="Doctor Workspace"
      portalNameAr="مساحة عمل الطبيب"
      portalColor="blue"
      navItems={navItems}
    >
      {children}
    </AppShell>
  );
}
