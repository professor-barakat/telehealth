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
  Plus,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";
import { I18nProvider, useI18n } from "./i18n";

/** Pages call t("message.key") or the older t("English", "عربي"); see docs/i18n.md. */
export function useLang() {
  return useI18n();
}

const ROLE_AR: Record<string, string> = {
  patient: "مريض", doctor: "طبيب", admin: "مدير النظام", nurse: "تمريض", receptionist: "استقبال",
  reception: "استقبال", lab: "المعمل",
};
function roleLabel(role: string, ar: boolean) {
  return ar ? ROLE_AR[role] ?? role : role.replace(/_/g, " ");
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
  /** Pages in the phone bottom bar, as in the designs' tab bars. Default: the first four menu items. */
  tabHrefs?: string[];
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
  tabHrefs,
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
  const tabs = tabHrefs ? navItems.filter((i) => tabHrefs.includes(i.href)) : navItems.slice(0, 4);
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

  // UI redesign: every portal uses the brand teal and the dark-teal side menu of the screen designs.
  // portalColor is kept so layouts don't change; it no longer picks a colour.
  void portalColor;
  const colorClasses = {
    accent: "bg-brand-400 text-nav",
    avatar: "bg-[#2B5C63] text-white",
    badge: "bg-amber-500 text-stone-900",
  };

  return (
    <div
      dir={isArabic ? "rtl" : "ltr"}
      className="min-h-screen bg-page text-ink flex flex-col lg:flex-row"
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
          "fixed lg:sticky lg:top-0 lg:h-screen inset-y-0 z-50 w-72 max-w-[85vw] lg:w-64 bg-nav text-[#E6F1F2] flex flex-col transition-transform duration-200 motion-reduce:transition-none",
          isArabic ? "right-0" : "left-0",
          sidebarOpen
            ? "translate-x-0"
            : isArabic
            ? "translate-x-full lg:translate-x-0"
            : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Brand */}
        <div className="px-5 pt-6 pb-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className={cn("w-9 h-9 rounded-[10px] flex items-center justify-center", colorClasses.accent)}>
              <Plus className="w-5 h-5" strokeWidth={2.6} aria-hidden />
            </div>
            <div>
              <div className="font-bold text-[15px] leading-tight text-white">
                {isArabic ? portalNameAr : portalName}
              </div>
              <div className="text-xs text-nav-text">TeleHealth</div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label={t("common.closeMenu")}
            className="lg:hidden p-2 -me-2 rounded-lg text-nav-text hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" aria-hidden />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-4 py-2 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center justify-between gap-2 px-3 min-h-11 rounded-[10px] text-sm font-semibold transition-colors",
                  active
                    ? "bg-nav-active text-white"
                    : "text-nav-text hover:bg-white/5 hover:text-white"
                )}
              >
                <span className="flex items-center gap-3">
                  {item.icon}
                  <span>{isArabic ? item.labelAr : item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={cn(
                      "min-w-[22px] px-[7px] py-px text-xs text-center rounded-full font-bold",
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
        <div className="m-4 mt-2 mb-[max(1rem,env(safe-area-inset-bottom))] p-3 rounded-xl bg-nav-card space-y-2">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm shrink-0",
                colorClasses.avatar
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
              <p className="text-sm font-semibold text-white truncate">
                {userName}
              </p>
              <p className="text-xs text-[#A9C3C6] capitalize">{roleLabel(userRole, isArabic)}</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center gap-2 text-sm lg:text-xs text-nav-text hover:text-white px-2 py-2 lg:py-1.5 rounded-md hover:bg-white/10 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t("common.signOut")}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header data-print="hide" className="h-14 lg:h-16 bg-white/95 backdrop-blur border-b border-line px-3 sm:px-4 lg:px-8 flex items-center justify-between gap-2 sticky top-0 z-30">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label={t("common.openMenu")}
              aria-expanded={sidebarOpen}
              aria-controls="app-sidebar"
              className="lg:hidden p-2 rounded-xl border border-line text-ink hover:bg-page"
            >
              <Menu className="w-5 h-5" aria-hidden />
            </button>
            {/* Where am I: the page's name from the menu, not the raw address */}
            <div className="flex items-center gap-1.5 text-sm text-muted min-w-0">
              <span className="hidden sm:inline whitespace-nowrap">{isArabic ? portalNameAr : portalName}</span>
              <ChevronRight className="hidden sm:block w-4 h-4 shrink-0 rtl:rotate-180" aria-hidden />
              <span className="font-bold text-ink truncate">
                {current ? (isArabic ? current.labelAr : current.label) : (isArabic ? portalNameAr : portalName)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Language Toggle */}
            <button
              onClick={toggleLang}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-xl border border-line text-xs font-semibold text-brand-600 hover:bg-brand-50 transition-colors"
              title={t("common.switchLanguageTitle")}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{t("common.switchLanguage")}</span>
            </button>

            {/* Notifications */}
            <div className="relative">
              <button type="button" onClick={openNotifications} aria-expanded={notifOpen} className="relative w-10 h-10 flex items-center justify-center rounded-xl border border-line text-ink hover:bg-page transition-colors" aria-label={unreadCount ? t("common.unread", { count: unreadCount }) : t("common.notifications")}>
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 end-1.5 w-2 h-2 bg-red-500 rounded-full" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute end-0 mt-2 w-[calc(100vw-1.5rem)] max-w-80 max-h-[70vh] sm:max-h-96 overflow-y-auto bg-white border border-line rounded-2xl shadow-lg z-50 divide-y divide-slate-100">
                  {notifs.length === 0 ? (
                    <p className="p-4 text-sm text-slate-500">{t("common.noNotifications")}</p>
                  ) : (
                    notifs.map((n) => (
                      <div key={n.id} className={cn("p-3", !n.read && "bg-brand-50")}>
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
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-line pb-[env(safe-area-inset-bottom)]">
          <ul className={cn("grid", ["grid-cols-1", "grid-cols-2", "grid-cols-3", "grid-cols-4", "grid-cols-5"][tabs.length])}>
            {tabs.map((item) => {
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link href={item.href} aria-current={active ? "page" : undefined}
                    className={cn("flex flex-col items-center justify-center gap-1 h-16 px-1 text-xs font-semibold [&_svg]:w-[22px] [&_svg]:h-[22px]", active ? "text-brand-600" : "text-[#5B6B74]")}>
                    <span className="flex items-center justify-center">{item.icon}</span>
                    <span className="w-full truncate text-center">{isArabic ? item.labelAr : item.label}</span>
                  </Link>
                </li>
              );
            })}
            <li>
              <button type="button" onClick={() => setSidebarOpen(true)} aria-controls="app-sidebar" aria-expanded={sidebarOpen}
                className={cn("w-full flex flex-col items-center justify-center gap-1 h-16 px-1 text-xs font-semibold", current && !tabs.includes(current) ? "text-brand-600" : "text-[#5B6B74]")}>
                <span className="flex items-center justify-center"><Menu className="w-[22px] h-[22px]" aria-hidden /></span>
                <span>{t("common.more")}</span>
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
}
