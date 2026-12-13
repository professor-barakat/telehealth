"use client";

import React from "react";
import { LayoutDashboard } from "lucide-react";
import { AppShell, NavItem } from "@/components/shared/AppShell";

const navItems: NavItem[] = [
  { label: "Orders & visits", labelAr: "الطلبات والزيارات", href: "/lab/dashboard", icon: <LayoutDashboard className="w-4 h-4" /> },
];

export default function LabLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell portalName="Lab Portal" portalNameAr="بوابة المعمل" portalColor="violet" navItems={navItems}>
      {children}
    </AppShell>
  );
}
