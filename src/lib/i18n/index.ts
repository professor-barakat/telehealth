// T-013: the i18n framework. Messages live in en.ts and ar.ts under shared keys; a message is a
// string with {placeholders}, or a set of plural forms chosen by Intl.PluralRules (Arabic has six).
// Works the same on the server and in the browser, with no extra packages.
import { en, type MessageKey } from "./en";
import { ar } from "./ar";

export type { MessageKey };
export const LOCALES = ["en", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
/** Cookie that remembers the choice, so server-rendered text and API messages can follow it. */
export const LOCALE_COOKIE = "th_lang";

type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Message = string | PluralForms;
export type Vars = Record<string, string | number>;

const CATALOGS: Record<Locale, Record<MessageKey, Message>> = { en, ar };
/** Intl locale used for numbers, dates and plurals. Latin digits, as the hospital's records use. */
const INTL: Record<Locale, string> = { en: "en-GB", ar: "ar-EG-u-nu-latn" };

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

export function dirOf(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}

/** The saved choice wins; otherwise the first supported language in Accept-Language. */
export function pickLocale(cookie?: string | null, acceptLanguage?: string | null): Locale {
  if (isLocale(cookie)) return cookie;
  const wanted = (acceptLanguage ?? "")
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.find((p) => p.trim().startsWith("q="));
      return { lang: tag.trim().toLowerCase().split("-")[0], q: q ? Number(q.trim().slice(2)) : 1 };
    })
    .filter((x) => x.lang && x.q > 0)
    .sort((a, b) => b.q - a.q);
  return wanted.find((w) => isLocale(w.lang))?.lang as Locale | undefined ?? DEFAULT_LOCALE;
}

function fill(text: string, vars: Vars | undefined, locale: Locale): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const v = vars[name];
    if (v === undefined) return whole;
    return typeof v === "number" ? formatNumber(locale, v) : v;
  });
}

/** Translates a key. Plural messages need a numeric `count`; a missing Arabic form falls back to English. */
export function translate(locale: Locale, key: MessageKey, vars?: Vars): string {
  const msg = CATALOGS[locale][key] ?? CATALOGS[DEFAULT_LOCALE][key];
  if (msg === undefined) return key;
  if (typeof msg === "string") return fill(msg, vars, locale);
  const count = typeof vars?.count === "number" ? vars.count : 0;
  const exact = count === 0 && msg.zero !== undefined ? "zero" : new Intl.PluralRules(INTL[locale]).select(count);
  return fill(msg[exact] ?? msg.other, vars, locale);
}

export function formatNumber(locale: Locale, n: number, opts?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(INTL[locale], opts).format(n);
}

/** Egyptian pounds, the platform's one currency. Payments store piasters (amountPiasters); lab prices store whole pounds, so pass priceEgp * 100. */
export function formatMoney(locale: Locale, piasters: number): string {
  return formatNumber(locale, piasters / 100, { style: "currency", currency: "EGP" });
}

/** Dates are shown in Cairo time whatever the server's zone. */
export function formatDate(locale: Locale, d: Date | string, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }): string {
  return new Intl.DateTimeFormat(INTL[locale], { timeZone: "Africa/Cairo", ...opts }).format(new Date(d));
}

/** Every key, for the catalog test. */
export function catalogs() {
  return CATALOGS;
}
