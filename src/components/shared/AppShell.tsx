"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Menu,
  X,
  Globe,
  LogOut,
  HeartPulse,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import { I18nProvider, useI18n } from "./i18n";

/** Pages call t("message.key") or the older t("English", "عربي"); see docs/i18n.md. */
export function useLang() {
  return useI18n();
}

export interface NavItem {
  label: string;
  labelAr: string;
  href: string;
  icon: React.ReactNode;
  badge?: number;
}

interface AppShellProps {
  children: React.ReactNode;
  portalName: string;
  portalNameAr: string;
  portalColor: "emerald" | "blue" | "slate" | "violet";
  navItems: NavItem[];
  unreadCount?: number;
}

export function AppShell(props: AppShellProps) {
  return (
    <I18nProvider>
      <Shell {...props} />
    </I18nProvider>
  );
}

function Shell({
  children,
  portalName,
  portalNameAr,
  portalColor,
  navItems,
}: AppShellProps) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { ar: isArabic, setLocale, t, date } = useI18n();
  const [me, setMe] = useState<{ name: string; role: string; unreadNotifications: number } | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  // Portal pages are per-user and time-dependent: render them on the client only.
  const [mounted, setMounted] = useState(false);
  const [notifs, setNotifs] = useState<{ id: string; title: string; message: string; read: boolean; createdAt: string }[]>([]);

  useEffect(() => {
    setMounted(true);
    api<{ name: string; role: string; unreadNotifications: number }>("/api/auth/me").then(setMe).catch(() => {});
  }, []);
  // Escape closes the mobile menu and the notifications list, as people expect from a popup.
  useEffect(() => {
    if (!sidebarOpen && !notifOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setSidebarOpen(false); setNotifOpen(false); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sidebarOpen, notifOpen]);
  const toggleLang = () => setLocale(isArabic ? "en" : "ar");
  const openNotifications = async () => {
    setNotifOpen((o) => !o);
    if (!notifOpen) {
      setNotifs(await api("/api/notifications"));
      await api("/api/notifications", { method: "POST" });
      setMe((m) => (m ? { ...m, unreadNotifications: 0 } : m));
    }
  };
  const logout = async () => {
    await api("/api/auth/logout", { method: "POST" });
    window.location.assign("/login"); // full reload clears client state after logout
  };
  const userName = me?.name ?? "…";
  const userRole = me?.role ?? "";
  const unreadCount = me?.unreadNotifications ?? 0;

  const colorClasses = {
    emerald: {
      accent: "bg-emerald-600 text-white",
      accentLight: "bg-emerald-50 text-emerald-700 border-emerald-200",
      badge: "bg-emerald-100 text-emerald-800",
      dot: "bg-emerald-500",
    },
    blue: {
      accent: "bg-blue-600 text-white",
      accentLight: "bg-blue-50 text-blue-700 border-blue-200",
      badge: "bg-blue-100 text-blue-800",
      dot: "bg-blue-500",
    },
    violet: {
      accent: "bg-violet-600 text-white",
      accentLight: "bg-violet-50 text-violet-700 border-violet-200",
      badge: "bg-violet-100 text-violet-800",
      dot: "bg-violet-500",
    },
    slate: {
      accent: "bg-slate-800 text-white",
      accentLight: "bg-slate-100 text-slate-800 border-slate-300",
      badge: "bg-slate-200 text-slate-800",
      dot: "bg-slate-600",
    },
  }[portalColor];

  return (
    <div
      dir={isArabic ? "rtl" : "ltr"}
      className="min-h-screen bg-slate-50 flex flex-col lg:flex-row"
    >
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-[60] focus:bg-white focus:px-3 focus:py-2 focus:rounded-lg focus:shadow focus:text-sm">
        {t("common.skipToContent")}
      </a>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label={t("common.closeMenu")}
          tabIndex={-1}
          className="fixed inset-0 bg-black/40 z-40 lg:hidden cursor-default"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside id="app-sidebar" data-print="hide"
        className={cn(
          "fixed lg:static inset-y-0 z-50 w-64 bg-white border-e border-slate-200 flex flex-col transition-transform duration-200",
          isArabic ? "right-0" : "left-0",
          sidebarOpen
            ? "translate-x-0"
            : isArabic
            ? "translate-x-full lg:translate-x-0"
            : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Brand */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
          <Link href="/" className="flex items-center gap-2.5">
            <div className={cn("p-2 rounded-lg", colorClasses.accent)}>
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-slate-900 text-sm leading-tight">
                TeleHealth
              </div>
              <div className="text-xs text-slate-500">
                {isArabic ? portalNameAr : portalName}
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label={t("common.closeMenu")}
            className="lg:hidden p-1 text-slate-500 hover:text-slate-800"
          >
            <X className="w-5 h-5" aria-hidden />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== "/" && pathname.startsWith(item.href + "/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                  isActive
                    ? colorClasses.accentLight + " border"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <span className="flex items-center gap-3">
                  {item.icon}
                  <span>{isArabic ? item.labelAr : item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={cn(
                      "px-2 py-0.5 text-xs rounded-full font-semibold",
                      colorClasses.badge
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "w-9 h-9 rounded-full flex items-center justify-center font-semibold text-sm",
                colorClasses.accent
              )}
            >
              {userName
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {userName}
              </p>
              <p className="text-xs text-slate-500 capitalize">{userRole}</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center gap-2 text-xs text-slate-500 hover:text-slate-800 px-2 py-1.5 rounded-md hover:bg-slate-100 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t("common.signOut")}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header data-print="hide" className="h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label={t("common.openMenu")}
              aria-expanded={sidebarOpen}
              aria-controls="app-sidebar"
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" aria-hidden />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-sm text-slate-500">
              <span>{isArabic ? portalNameAr : portalName}</span>
              <ChevronRight className="w-4 h-4" />
              <span className="font-medium text-slate-900 capitalize">
                {pathname.split("/").filter(Boolean).slice(-1)[0] || t("common.dashboard")}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Toggle */}
            <button
              onClick={toggleLang}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
              title={t("common.switchLanguageTitle")}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{t("common.switchLanguage")}</span>
            </button>

            {/* Notifications */}
            <div className="relative">
              <button type="button" onClick={openNotifications} aria-expanded={notifOpen} className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors" aria-label={unreadCount ? t("common.unread", { count: unreadCount }) : t("common.notifications")}>
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute end-0 mt-2 w-80 max-h-96 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg z-50 divide-y divide-slate-100">
                  {notifs.length === 0 ? (
                    <p className="p-4 text-sm text-slate-500">{t("common.noNotifications")}</p>
                  ) : (
                    notifs.map((n) => (
                      <div key={n.id} className={cn("p-3", !n.read && "bg-blue-50/50")}>
                        <p className="text-sm font-medium text-slate-900">{n.title}</p>
                        <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                        <p className="text-[10px] text-slate-500 mt-1">{date(n.createdAt)}</p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main id="main-content" tabIndex={-1} className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto focus:outline-none">
          {mounted ? children : null}
        </main>
      </div>
    </div>
  );
}
