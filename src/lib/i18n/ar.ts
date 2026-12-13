// Arabic messages, written in the Egyptian Arabic the platform's patients use.
import type { MessageKey } from "./en";
import type { Message } from "./index";

export const ar: Record<MessageKey, Message> = {
  "common.signOut": "تسجيل الخروج",
  "common.loading": "بيحمّل…",
  "common.save": "حفظ",
  "common.cancel": "إلغاء",
  "common.back": "رجوع",
  "common.dashboard": "الرئيسية",
  "common.notifications": "الإشعارات",
  "common.noNotifications": "مفيش إشعارات",
  "common.switchLanguage": "EN",
  "common.switchLanguageTitle": "Switch to English",
  "common.unread": {
    zero: "مفيش إشعارات جديدة",
    one: "إشعار جديد واحد",
    two: "إشعارين جداد",
    few: "{count} إشعارات جديدة",
    many: "{count} إشعار جديد",
    other: "{count} إشعار جديد",
  },
  "common.appointments": {
    zero: "مفيش مواعيد",
    one: "ميعاد واحد",
    two: "ميعادين",
    few: "{count} مواعيد",
    many: "{count} ميعاد",
    other: "{count} ميعاد",
  },

  "login.title": "تسجيل الدخول",
  "login.email": "الإيميل",
  "login.password": "كلمة السر",
  "login.submit": "دخول",
  "login.smsLink": "للمرضى: ادخل بكود على الموبايل",
  "login.mfaHelp": "اكتب الكود اللي ظاهر في تطبيق المصادقة على موبايلك.",
  "login.mfaCode": "كود التطبيق",
  "login.verify": "تأكيد",
  "login.sendCode": "ابعت الكود",
  "login.smsSent": "لو الإيميل ده مسجّل كمريض وعليه رقم موبايل، هيوصلك كود من 6 أرقام في رسالة.",
  "login.smsCode": "كود الرسالة",
  "login.backToPassword": "رجوع للدخول بكلمة السر",
  "login.newPatient": "مريض جديد؟",
  "login.createAccount": "اعمل حساب",
  "login.demoAccounts": "حسابات التجربة (كلمة السر: {password})",
};
