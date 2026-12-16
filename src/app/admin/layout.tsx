"use client";

import React from "react";
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Building2,
  Cpu,
  FileSearch,
  Settings,
  DatabaseZap,
  GitMerge,
  Wallet,
  FileBarChart,
} from "lucide-react";
import { AppShell, type NavItem } from "@/components/shared/AppShell";

// Menu names from the admin screens (AdminNav): operations board, users and permissions, clinics
// and schedules, AI services and log; then the rest of the admin tools.
const navItems: NavItem[] = [
  { label: "Operations", labelAr: "لوحة التشغيل", href: "/admin/dashboard", icon: <LayoutDashboard className="w-4 h-4" /> },
  { label: "Users", labelAr: "المستخدمين", href: "/admin/users", icon: <Users className="w-4 h-4" /> },
  { label: "Roles & permissions", labelAr: "الصلاحيات", href: "/admin/roles", icon: <ShieldCheck className="w-4 h-4" /> },
  { label: "Clinics & schedules", labelAr: "العيادات والمواعيد", href: "/admin/departments", icon: <Building2 className="w-4 h-4" /> },
  { label: "AI services", labelAr: "خدمات الذكاء الاصطناعي", href: "/admin/ai-monitor", icon: <Cpu className="w-4 h-4" /> },
  { label: "Audit log", labelAr: "سجل المراجعة", href: "/admin/audit", icon: <FileSearch className="w-4 h-4" /> },
  { label: "Organizations", labelAr: "الجهات", href: "/admin/organizations", icon: <Building2 className="w-4 h-4" /> },
  { label: "Duplicate patients", labelAr: "المرضى المكررين", href: "/admin/patients", icon: <GitMerge className="w-4 h-4" /> },
  { label: "Payments", labelAr: "المدفوعات", href: "/admin/payments", icon: <Wallet className="w-4 h-4" /> },
  { label: "Monthly report", labelAr: "التقرير الشهري", href: "/admin/reports", icon: <FileBarChart className="w-4 h-4" /> },
  { label: "Data migration", labelAr: "نقل البيانات", href: "/admin/import", icon: <DatabaseZap className="w-4 h-4" /> },
  { label: "Settings", labelAr: "الإعدادات", href: "/admin/settings", icon: <Settings className="w-4 h-4" /> },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell
      portalName="Admin Portal"
      portalNameAr="بوابة الإدارة"
      portalColor="slate"
      navItems={navItems}
      tabHrefs={["/admin/dashboard", "/admin/users", "/admin/ai-monitor"]}
    >
      {children}
    </AppShell>
  );
}
