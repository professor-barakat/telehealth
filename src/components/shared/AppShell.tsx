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
  // While the mobile menu is open the page behind it should not scroll.
  useEffect(() => {
    if (!sidebarOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [sidebarOpen]);
  const isActive = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
  const current = navItems.find((i) => isActive(i.href));
  // T-108/UX: on phones the first four pages sit in a bottom bar, the rest stay in the menu.
  const tabs = navItems.slice(0, 4);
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
          "fixed lg:sticky lg:top-0 lg:h-screen inset-y-0 z-50 w-72 max-w-[85vw] lg:w-64 bg-white border-e border-slate-200 flex flex-col transition-transform duration-200 motion-reduce:transition-none",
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
            className="lg:hidden p-2 -me-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100"
          >
            <X className="w-5 h-5" aria-hidden />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center justify-between px-3 py-3 lg:py-2.5 rounded-lg text-sm font-medium transition-colors",
                  active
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
        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-200 space-y-3">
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
            className="w-full flex items-center gap-2 text-sm lg:text-xs text-slate-600 hover:text-slate-800 px-2 py-2 lg:py-1.5 rounded-md hover:bg-slate-100 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t("common.signOut")}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header data-print="hide" className="h-14 lg:h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-4 lg:px-8 flex items-center justify-between gap-2 sticky top-0 z-30">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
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
            {/* Where am I: the page's name from the menu, not the raw address */}
            <div className="flex items-center gap-1.5 text-sm text-slate-500 min-w-0">
              <span className="hidden sm:inline whitespace-nowrap">{isArabic ? portalNameAr : portalName}</span>
              <ChevronRight className="hidden sm:block w-4 h-4 shrink-0 rtl:rotate-180" aria-hidden />
              <span className="font-semibold sm:font-medium text-slate-900 truncate">
                {current ? (isArabic ? current.labelAr : current.label) : (isArabic ? portalNameAr : portalName)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Language Toggle */}
            <button
              onClick={toggleLang}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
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
                  <span className="absolute top-1.5 end-1.5 w-2 h-2 bg-red-500 rounded-full" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute end-0 mt-2 w-[calc(100vw-1.5rem)] max-w-80 max-h-[70vh] sm:max-h-96 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg z-50 divide-y divide-slate-100">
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
        <main id="main-content" tabIndex={-1} className="flex-1 px-3 py-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto focus:outline-none">
          {mounted ? children : null}
        </main>

        {/* Bottom bar on phones and small tablets: the main pages one tap away, the rest under More. */}
        <nav aria-label={t("common.quickNav")} data-print="hide"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
          <ul className={cn("grid", ["grid-cols-1", "grid-cols-2", "grid-cols-3", "grid-cols-4", "grid-cols-5"][tabs.length])}>
            {tabs.map((item) => {
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link href={item.href} aria-current={active ? "page" : undefined}
                    className={cn("flex flex-col items-center justify-center gap-0.5 h-16 px-1 text-[11px] font-medium", active ? "text-slate-900" : "text-slate-500")}>
                    <span className={cn("flex items-center justify-center w-10 h-7 rounded-full", active && colorClasses.accentLight)}>{item.icon}</span>
                    <span className="w-full truncate text-center">{isArabic ? item.labelAr : item.label}</span>
                  </Link>
                </li>
              );
            })}
            <li>
              <button type="button" onClick={() => setSidebarOpen(true)} aria-controls="app-sidebar" aria-expanded={sidebarOpen}
                className={cn("w-full flex flex-col items-center justify-center gap-0.5 h-16 px-1 text-[11px] font-medium", current && !tabs.includes(current) ? "text-slate-900" : "text-slate-500")}>
                <span className={cn("flex items-center justify-center w-10 h-7 rounded-full", current && !tabs.includes(current) && colorClasses.accentLight)}><Menu className="w-4 h-4" aria-hidden /></span>
                <span>{t("common.more")}</span>
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
}
