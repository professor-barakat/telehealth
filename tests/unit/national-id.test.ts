import { describe, expect, it } from "vitest";
import { parseNationalId } from "@/lib/migration/national-id";

describe("parseNationalId", () => {
  it("reads date of birth, gender and governorate", () => {
    // 2 = 1900s, 900515 = 1990-05-15, 22 = Beni Suef, sequence 1234 (4 even → female), check 5
    const r = parseNationalId("29005152212345");
    expect(r.valid).toBe(true);
    expect(r.dateOfBirth).toBe("1990-05-15");
    expect(r.governorate).toBe("بني سويف");
    expect(r.gender).toBe("female");
  });
  it("accepts Arabic digits", () => {
    expect(parseNationalId("٢٩٠٠٥١٥٢٢١٢٣٥٥").gender).toBe("male");
  });
  it("rejects wrong length, century, date and governorate", () => {
    expect(parseNationalId("123").valid).toBe(false);
    expect(parseNationalId("19005152212345").valid).toBe(false);
    expect(parseNationalId("29013322212345").valid).toBe(false);
    expect(parseNationalId("29005159912345").valid).toBe(false);
    expect(parseNationalId("").valid).toBe(false);
  });
  it("rejects a birth date in the future", () => {
    expect(parseNationalId("39901012212345").valid).toBe(false);
  });
});
