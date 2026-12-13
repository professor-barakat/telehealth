"use client";

import React from "react";
import { CalendarCheck } from "lucide-react";
import { AppShell, NavItem } from "@/components/shared/AppShell";

const navItems: NavItem[] = [
  { label: "Today's clinic", labelAr: "مواعيد اليوم", href: "/clinic/today", icon: <CalendarCheck className="w-4 h-4" /> },
];

// T-104: one portal for nurses and receptionists; the API decides what each one sees and may do.
export default function ClinicLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell portalName="Clinic Desk" portalNameAr="مكتب العيادة" portalColor="emerald" navItems={navItems}>
      {children}
    </AppShell>
  );
}
