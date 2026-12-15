"use client";
// T-013: the browser side of i18n. Keeps the choice in a cookie (so the server can read it too),
// sets <html lang dir>, and gives pages t(key, vars). The older t("English", "عربي") pairs still work.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { DEFAULT_LOCALE, LOCALE_COOKIE, dirOf, formatDate, formatNumber, isLocale, pickLocale, translate, type Locale, type MessageKey, type Vars } from "@/lib/i18n";

function readCookie(name: string): string | null {
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
}

export function initialLocale(): Locale {
  if (typeof document === "undefined") return DEFAULT_LOCALE;
  const legacy = localStorage.getItem(LOCALE_COOKIE); // the first version kept it here
  return pickLocale(readCookie(LOCALE_COOKIE) ?? (isLocale(legacy) ? legacy : null), navigator.languages?.join(","));
}

/** Sets <html lang dir> to match. Writes nothing, so it is safe to run on every render. */
export function applyLocale(locale: Locale) {
  document.documentElement.lang = locale;
  document.documentElement.dir = dirOf(locale);
}

/** Remembers the choice. Only a real choice calls this: the first render after hydration uses the
 *  server's English snapshot, and saving that would wipe a saved Arabic choice before it is read. */
export function saveLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
  localStorage.setItem(LOCALE_COOKIE, locale);
  applyLocale(locale);
}

interface I18n {
  locale: Locale;
  ar: boolean;
  setLocale: (l: Locale) => void;
  /** t("login.title") or, for older pages, t("English", "عربي"). */
  t: (keyOrEnglish: string, arabicOrVars?: string | Vars) => string;
  num: (n: number) => string;
  date: (d: Date | string, opts?: Intl.DateTimeFormatOptions) => string;
}

const Ctx = createContext<I18n | null>(null);

export function makeI18n(locale: Locale, setLocale: (l: Locale) => void): I18n {
  return {
    locale,
    ar: locale === "ar",
    setLocale,
    t: (keyOrEnglish, arabicOrVars) =>
      typeof arabicOrVars === "string"
        ? (locale === "ar" ? arabicOrVars : keyOrEnglish)
        : translate(locale, keyOrEnglish as MessageKey, arabicOrVars),
    num: (n) => formatNumber(locale, n),
    date: (d, opts) => formatDate(locale, d, opts),
  };
}

const CHANGE_EVENT = "th:locale";
function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  // The server renders English; the browser switches to the saved choice right after hydration.
  const locale = useSyncExternalStore(subscribe, initialLocale, () => DEFAULT_LOCALE);
  useEffect(() => applyLocale(locale), [locale]);
  const setLocale = useCallback((l: Locale) => {
    saveLocale(l);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  const value = useMemo(() => makeI18n(locale, setLocale), [locale, setLocale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Outside a provider this falls back to English, so a component never crashes for lack of one. */
export function useI18n(): I18n {
  return useContext(Ctx) ?? makeI18n(DEFAULT_LOCALE, () => {});
}
