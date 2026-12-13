// T-069: outside messages carry no clinical details: only that something new is waiting in the app.
// SMS and WhatsApp can be read by anyone holding the phone, and e-mail leaves the platform.
export type NotificationType = "appointment" | "reminder" | "result" | "system";

/** Notification types that are copied to SMS / WhatsApp / e-mail. "system" stays in-app only. */
export const EXTERNAL_TYPES: NotificationType[] = ["appointment", "reminder", "result"];

const LINE: Record<NotificationType, string> = {
  appointment: "عندك تحديث جديد في مواعيدك",
  reminder: "عندك تذكير جديد",
  result: "عندك تحديث جديد في ملفك الطبي",
  system: "عندك إشعار جديد",
};

export function renderExternal(channel: "sms" | "whatsapp" | "email" | "push", type: NotificationType, title: string, appUrl: string) {
  const line = LINE[type] ?? LINE.system;
  if (channel === "email") {
    return {
      subject: `Telehealth: ${title}`,
      text: `${line}: ${title}.\nافتح التطبيق علشان تشوف التفاصيل: ${appUrl}\n\nYou have a new update in Telehealth. Open the app to see it.\nلإيقاف الرسايل دي غيّر إعدادات الإشعارات من صفحة حسابك.`,
    };
  }
  // A push shows on the lock screen: the same rule, nothing clinical, and short.
  if (channel === "push") return { subject: "Telehealth", text: `${line}. ${title}`.slice(0, 120) };
  // Keep SMS within one Arabic segment (70 chars) when the title is short.
  return { text: `Telehealth: ${line}. ${title}`.slice(0, channel === "sms" ? 140 : 500) };
}
