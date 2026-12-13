import { describe, it, expect } from "vitest";
import { applyTriageRules, normalizeArabic, maxUrgency } from "@/lib/triage-rules";

describe("triage rules v2 (T-019)", () => {
  it.each([
    ["عندي وجع في صدري من ساعة وعرقان", "emergency", "Chest pain"],
    ["مش عارف اتنفس خالص", "emergency", "Shortness of breath"],
    ["بابا بوقه معوج ولسانه تقيل", "emergency", "Possible stroke signs"],
    ["أمي أُغمي عليها في المطبخ", "emergency", "Loss of consciousness"],
    ["أنا حامل في الشهر التالت ونزل مني دم", "emergency", "Bleeding in pregnancy"],
    ["حاسس إني عايز أموت ومش لاقي حل", "emergency", "Self-harm risk"],
    ["السكر عالي جدا ومش بشوف كويس", "urgent", "Very high glucose with symptoms"],
    ["حرارتي ٣٩ من امبارح", "urgent", "High fever"],
    ["I have crushing chest pain", "emergency", "Chest pain"],
  ])("%s → %s", (text, urgency, flag) => {
    const r = applyTriageRules(text);
    expect(r.urgency).toBe(urgency);
    expect(r.redFlags).toContain(flag);
  });

  it("ignores a warning sign that the patient says they do not have", () => {
    expect(applyTriageRules("كحة بقالها أسبوع ومفيش ألم في صدري").urgency).toBe("routine");
    expect(applyTriageRules("cough for a week, no chest pain").urgency).toBe("routine");
  });

  it("leaves ordinary complaints routine", () => {
    expect(applyTriageRules("عايز أتابع الضغط بتاعي").urgency).toBe("routine");
    expect(applyTriageRules("حبوب في وشي من شهر").redFlags).toEqual([]);
  });

  it("raises fever in babies and older adults to urgent", () => {
    expect(applyTriageRules("عنده سخونية", { age: 0 }).urgency).toBe("urgent");
    expect(applyTriageRules("عنده سخونية", { age: 30 }).urgency).toBe("routine");
    expect(applyTriageRules("عنده سخونية", { age: 80 }).urgency).toBe("urgent");
  });

  it("suggests the specialty of the most serious rule", () => {
    expect(applyTriageRules("وجع في صدري").specialty).toBe("Cardiology");
  });

  it("normalises Arabic spelling and digits", () => {
    expect(normalizeArabic("إغماءة ٣٩")).toBe(normalizeArabic("اغماءه 39"));
    expect(maxUrgency("urgent", "routine")).toBe("urgent");
    expect(maxUrgency("urgent", "emergency")).toBe("emergency");
  });
});
