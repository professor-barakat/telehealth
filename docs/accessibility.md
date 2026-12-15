# Accessibility (T-108)

The target is WCAG 2.1 level AA. This page says what the code checks on every push, what was fixed,
and what still needs people and real devices.

## Checked on every push

| Check | Where | What it stops |
|---|---|---|
| jsx-a11y recommended rules | `eslint.config.mjs` | Labels not tied to their fields, clickable `div`s with no keyboard access, invalid ARIA, `autoFocus` without a reason |
| Accessible-name scan | `scripts/a11y-scan.ts`, run by `tests/unit/a11y.test.ts` | Buttons and links that hold only an icon and have no `aria-label`; fields whose only hint is a placeholder |
| Arabic and English keys | `tests/unit/i18n.test.ts` | A label that exists in one language only |

Run the scan by hand with `npx tsx scripts/a11y-scan.ts`.

## Fixed in this pass

- Every icon-only button has a name (close, menu, remove an hour, remove time off, send a question).
- Every form field has a label: 40 fields had only a placeholder or a nearby heading. A placeholder
  disappears as you type and many screen readers don't read it.
- The admin settings and departments forms now tie each label to its field (`htmlFor` and `id`).
- Text contrast: grey hint text (`slate-400`, about 2.6:1 on white) is now `slate-500` (about 4.8:1),
  which passes the 4.5:1 that AA asks for small text. This covered 36 places, the AI disclaimers among them.
- The app frame (`AppShell`): a "Skip to main content" link as the first thing a keyboard reaches;
  the mobile menu button says whether the menu is open; Escape closes the menu and the notifications
  list; the dark overlay behind the menu is a real button for screen readers.
- `<html lang>` and `dir` follow the language picked (Arabic is right-to-left). This was already in place.
- Icons are hidden from screen readers by default (lucide-react 1.x adds `aria-hidden`).

## Still needs people and devices

- A pass with a real screen reader: NVDA on Windows, VoiceOver on iPhone, and TalkBack on Android,
  in Arabic as well as English. Arabic voices read mixed Arabic and English text (drug names, units)
  in ways a code check can't predict.
- Keyboard-only walk through each portal's main task: book a visit, join a call, read a lab result.
- Contrast of coloured badges and charts, checked with a tool on the running app.
- Zoom to 200% and a 320px-wide screen (WCAG reflow).
- Ideally, a few patients who use assistive technology, since they are the real test.
