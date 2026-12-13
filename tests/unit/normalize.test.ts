import { describe, expect, it } from "vitest";
import {
  asciiDigits, digitsOnly, normalizeName, hasArabic, jaroWinkler, nameSimilarity,
  parseDate, parseNumber, parseGender, normalizePhone,
} from "@/lib/migration/normalize";

describe("normalize", () => {
  it("converts Arabic-Indic digits", () => {
    expect(asciiDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(digitsOnly("٠١٠-١٢٣ ٤٥٦٧٨")).toBe("01012345678");
  });
  it("normalizes Arabic name variants to the same form", () => {
    expect(normalizeName("أحمد عبد الله")).toBe(normalizeName("احمد عبدالله"));
    expect(normalizeName("فاطمة")).toBe(normalizeName("فاطمه"));
    expect(normalizeName("مُنى")).toBe(normalizeName("مني"));
  });
  it("detects Arabic", () => {
    expect(hasArabic("Ahmed")).toBe(false);
    expect(hasArabic("أحمد")).toBe(true);
  });
  it("scores similar names high and different names low", () => {
    expect(jaroWinkler("martha", "marhta")).toBeGreaterThan(0.95);
    expect(nameSimilarity("محمد احمد علي", "محمد أحمد على")).toBeGreaterThan(0.95);
    expect(nameSimilarity("محمد احمد", "سارة خالد")).toBeLessThan(0.7);
  });
  it("parses hospital date formats, day first", () => {
    expect(parseDate("2024-03-01")).toBe("2024-03-01");
    expect(parseDate("01/03/2024")).toBe("2024-03-01");
    expect(parseDate("20240301")).toBe("2024-03-01");
    expect(parseDate("31/02/2024")).toBeNull();
    expect(parseDate("not a date")).toBeNull();
    expect(parseDate("2024-03-01 10:30")).toBe("2024-03-01T10:30:00+02:00");
  });
  it("parses numbers with Arabic decimal separators", () => {
    expect(parseNumber("٧٫٥")).toBe(7.5);
    expect(parseNumber("1,2")).toBe(1.2);
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("abc")).toBeNull();
  });
  it("parses gender in Arabic and English", () => {
    expect(parseGender("ذكر")).toBe("male");
    expect(parseGender("أنثى")).toBe("female");
    expect(parseGender("F")).toBe("female");
    expect(parseGender("?")).toBeNull();
  });
  it("normalizes Egyptian mobile numbers", () => {
    expect(normalizePhone("+20 100 123 4567")).toBe("01001234567");
    expect(normalizePhone("1001234567")).toBe("01001234567");
    expect(normalizePhone("0123")).toBeNull();
  });
});
