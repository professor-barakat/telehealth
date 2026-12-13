// Egyptian national ID (الرقم القومي): 14 digits
//   [0]      century: 2 = 1900s, 3 = 2000s
//   [1..6]   date of birth YYMMDD
//   [7..8]   governorate of birth code
//   [9..12]  sequence; digit [12] is odd for males, even for females
//   [13]     check digit (algorithm is not published, so it is not verified here)
import { digitsOnly } from "./normalize";

export const GOVERNORATES: Record<string, string> = {
  "01": "القاهرة", "02": "الإسكندرية", "03": "بورسعيد", "04": "السويس",
  "11": "دمياط", "12": "الدقهلية", "13": "الشرقية", "14": "القليوبية",
  "15": "كفر الشيخ", "16": "الغربية", "17": "المنوفية", "18": "البحيرة",
  "19": "الإسماعيلية", "21": "الجيزة", "22": "بني سويف", "23": "الفيوم",
  "24": "المنيا", "25": "أسيوط", "26": "سوهاج", "27": "قنا", "28": "أسوان",
  "29": "الأقصر", "31": "البحر الأحمر", "32": "الوادي الجديد", "33": "مطروح",
  "34": "شمال سيناء", "35": "جنوب سيناء", "88": "خارج الجمهورية",
};

export interface NationalIdInfo {
  valid: boolean;
  value: string; // normalized digits
  error?: string;
  dateOfBirth?: string; // YYYY-MM-DD
  gender?: "male" | "female";
  governorate?: string;
}

export function parseNationalId(input: unknown): NationalIdInfo {
  const value = digitsOnly(String(input ?? ""));
  if (!value) return { valid: false, value, error: "الرقم القومي فاضي" };
  if (value.length !== 14) return { valid: false, value, error: `الرقم القومي لازم 14 رقم (موجود ${value.length})` };
  const century = value[0] === "2" ? 1900 : value[0] === "3" ? 2000 : null;
  if (!century) return { valid: false, value, error: "أول رقم في الرقم القومي لازم 2 أو 3" };
  const y = century + Number(value.slice(1, 3));
  const m = Number(value.slice(3, 5));
  const d = Number(value.slice(5, 7));
  const dob = new Date(Date.UTC(y, m - 1, d));
  if (m < 1 || m > 12 || dob.getUTCDate() !== d || dob.getUTCMonth() !== m - 1) {
    return { valid: false, value, error: "تاريخ الميلاد جوه الرقم القومي مش صحيح" };
  }
  if (dob.getTime() > Date.now()) return { valid: false, value, error: "تاريخ الميلاد في المستقبل" };
  const gov = value.slice(7, 9);
  if (!GOVERNORATES[gov]) return { valid: false, value, error: `كود المحافظة ${gov} مش معروف` };
  return {
    valid: true,
    value,
    dateOfBirth: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    gender: Number(value[12]) % 2 === 1 ? "male" : "female",
    governorate: GOVERNORATES[gov],
  };
}
