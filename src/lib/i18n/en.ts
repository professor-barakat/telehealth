// English messages. Keys are shared with ar.ts; tests/unit/i18n.test.ts checks that both files
// have the same keys and the same {placeholders}.
export const en = {
  "common.signOut": "Sign out",
  "common.openMenu": "Open menu",
  "common.closeMenu": "Close menu",
  "common.more": "More",
  "common.quickNav": "Quick navigation",
  "common.skipToContent": "Skip to main content",
  "common.loading": "Loading…",
  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.back": "Back",
  "common.dashboard": "Dashboard",
  "common.notifications": "Notifications",
  "common.noNotifications": "No notifications",
  "common.switchLanguage": "عربي",
  "common.switchLanguageTitle": "Switch to Arabic",
  "common.unread": { one: "{count} unread notification", other: "{count} unread notifications" },
  "common.appointments": { zero: "No appointments", one: "{count} appointment", other: "{count} appointments" },

  "login.title": "Sign in",
  "login.email": "Email",
  "login.password": "Password",
  "login.submit": "Sign in",
  "login.smsLink": "Patients: sign in with a code by SMS",
  "login.mfaHelp": "Enter the code from your authenticator app.",
  "login.mfaCode": "Authenticator code",
  "login.verify": "Verify",
  "login.sendCode": "Send code",
  "login.smsSent": "If this e-mail belongs to a patient with a phone number, a 6-digit code is on its way.",
  "login.smsCode": "SMS code",
  "login.backToPassword": "Back to password sign-in",
  "login.newPatient": "New patient?",
  "login.createAccount": "Create an account",
  "login.demoAccounts": "Demo accounts (password: {password})",
} as const;

export type MessageKey = keyof typeof en;
