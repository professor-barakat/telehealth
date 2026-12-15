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

const navItems: NavItem[] = [
  {
    label: "Dashboard",
    labelAr: "لوحة القيادة",
    href: "/admin/dashboard",
    icon: <LayoutDashboard className="w-4 h-4" />,
  },
  {
    label: "Users",
    labelAr: "المستخدمون",
    href: "/admin/users",
    icon: <Users className="w-4 h-4" />,
  },
  {
    label: "Roles & Permissions",
    labelAr: "الأدوار والصلاحيات",
    href: "/admin/roles",
    icon: <ShieldCheck className="w-4 h-4" />,
  },
  {
    label: "Departments",
    labelAr: "الأقسام",
    href: "/admin/departments",
    icon: <Building2 className="w-4 h-4" />,
  },
  {
    label: "Organizations",
    labelAr: "الجهات",
    href: "/admin/organizations",
    icon: <Building2 className="w-4 h-4" />,
  },
  {
    label: "Duplicate Patients",
    labelAr: "المرضى المكررين",
    href: "/admin/patients",
    icon: <GitMerge className="w-4 h-4" />,
  },
  {
    label: "Payments",
    labelAr: "المدفوعات",
    href: "/admin/payments",
    icon: <Wallet className="w-4 h-4" />,
  },
  {
    label: "Monthly Report",
    labelAr: "التقرير الشهري",
    href: "/admin/reports",
    icon: <FileBarChart className="w-4 h-4" />,
  },
  {
    label: "Data Migration",
    labelAr: "نقل البيانات",
    href: "/admin/import",
    icon: <DatabaseZap className="w-4 h-4" />,
  },
  {
    label: "AI Jobs Monitor",
    labelAr: "مراقبة الذكاء الاصطناعي",
    href: "/admin/ai-monitor",
    icon: <Cpu className="w-4 h-4" />,
  },
  {
    label: "Audit Logs",
    labelAr: "سجلات التدقيق",
    href: "/admin/audit",
    icon: <FileSearch className="w-4 h-4" />,
  },
  {
    label: "Settings",
    labelAr: "الإعدادات",
    href: "/admin/settings",
    icon: <Settings className="w-4 h-4" />,
  },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AppShell
      portalName="Admin Console"
      portalNameAr="لوحة تحكم الإدارة"
      portalColor="slate"
      navItems={navItems}
    >
      {children}
    </AppShell>
  );
}
