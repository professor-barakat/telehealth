import { describe, expect, it } from "vitest";
import { catalogs, dirOf, formatDate, formatMoney, pickLocale, translate } from "@/lib/i18n";
import { makeI18n } from "@/components/shared/i18n";

const placeholders = (m: unknown) =>
  [...new Set(JSON.stringify(m).match(/\{\w+\}/g) ?? [])].filter((p) => p !== "{count}").sort();

describe("i18n catalogs", () => {
  const { en, ar } = catalogs();

  it("have the same keys in Arabic and English", () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
  });

  it("keep the same placeholders in both languages", () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(ar[key]), key).toEqual(placeholders(en[key]));
    }
  });

  it("have no empty or untranslated Arabic text", () => {
    for (const [key, msg] of Object.entries(ar)) {
      const texts = typeof msg === "string" ? [msg] : Object.values(msg);
      for (const text of texts) expect(text.trim(), key).not.toBe("");
      if (key !== "common.switchLanguage" && key !== "common.switchLanguageTitle") {
        expect(texts.some((x) => /[؀-ۿ]/.test(x)), key).toBe(true);
      }
    }
  });
});

describe("translate", () => {
  it("fills placeholders", () => {
    expect(translate("en", "login.demoAccounts", { password: "x" })).toBe("Demo accounts (password: x)");
    expect(translate("ar", "login.demoAccounts", { password: "x" })).toBe("حسابات التجربة (كلمة السر: x)");
  });

  it("uses Arabic plural forms", () => {
    expect(translate("ar", "common.appointments", { count: 0 })).toBe("مفيش مواعيد");
    expect(translate("ar", "common.appointments", { count: 1 })).toBe("ميعاد واحد");
    expect(translate("ar", "common.appointments", { count: 2 })).toBe("ميعادين");
    expect(translate("ar", "common.appointments", { count: 5 })).toBe("5 مواعيد");
    expect(translate("ar", "common.appointments", { count: 11 })).toBe("11 ميعاد");
    expect(translate("en", "common.appointments", { count: 1 })).toBe("1 appointment");
    expect(translate("en", "common.appointments", { count: 3 })).toBe("3 appointments");
  });
});

describe("locale choice and formatting", () => {
  it("prefers the saved choice, then Accept-Language, then English", () => {
    expect(pickLocale("ar", "en-US")).toBe("ar");
    expect(pickLocale(null, "fr;q=0.9, ar-EG;q=0.8, en;q=0.5")).toBe("ar");
    expect(pickLocale("de", "fr")).toBe("en");
    expect(pickLocale(undefined, "ar;q=0")).toBe("en");
  });

  it("sets direction", () => {
    expect(dirOf("ar")).toBe("rtl");
    expect(dirOf("en")).toBe("ltr");
  });

  it("shows money in pounds and dates in Cairo time", () => {
    expect(formatMoney("en", 35000)).toContain("350");
    expect(formatMoney("ar", 35000)).toContain("350");
    // 22:30 UTC is 00:30 the next day in Cairo (UTC+2 in December)
    expect(formatDate("en", "2026-12-13T22:30:00Z", { dateStyle: "short", timeStyle: "short" })).toContain("14/12/2026");
  });

  it("keeps the older t(English, Arabic) pairs working", () => {
    const ar = makeI18n("ar", () => {});
    expect(ar.t("Save", "حفظ")).toBe("حفظ");
    expect(ar.t("common.save")).toBe("حفظ");
    expect(makeI18n("en", () => {}).t("Save", "حفظ")).toBe("Save");
  });
});
