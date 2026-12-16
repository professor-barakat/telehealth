# Design system (T-012, T-188)

The screens are built from Tailwind classes and a small set of shared components in
`src/components/ui.tsx`. This page is the token set and the rules, so a new screen looks and behaves
like the others. Check a new screen against it, and against `docs/accessibility.md`.

## Tokens

### Brand and portal colours

All portals share one teal brand, taken from the Telehealth screen designs (28 screens: patient on
the phone, doctor and admin on the web and the phone). The scale lives in `src/app/globals.css` as
`brand-50` to `brand-900`, so `bg-brand-600`, `text-brand-700` and so on work everywhere.

| Token | Value | Used for |
|---|---|---|
| `brand-600` | `#0B6E69` | Main buttons, active tab, links, focus ring |
| `brand-700` | `#08524E` | Hover on main buttons |
| `brand-100` / `brand-200` | `#E0F2F1` / `#B9D3D1` | Light fills and borders of secondary buttons |
| `nav` | `#0F2A30` | Dark side menu on the web |
| `nav-active` / `nav-card` | `#1F5961` / `#163A41` | Active menu item, user card in the menu |
| `page` / `line` | `#F4F7F8` / `#DCE4E8` | Page background, card borders |
| `ink` / `muted` | `#13232B` / `#52616B` | Main text, secondary text |

The font is IBM Plex Sans Arabic (loaded with `next/font` in `src/app/layout.tsx`), for Arabic and
Latin text. On phones the side menu becomes a white bottom bar with up to four tabs; a portal picks
them with `tabHrefs` on `AppShell`. Cards are white with a 16px radius and a `line` border. `Stat`
in `ui.tsx` is the number tile used on the dashboards.

### Meaning colours

| Meaning | Text | Background and border | Used for |
|---|---|---|---|
| Danger, error, emergency | `rose-700` / `rose-800` | `rose-50`, `rose-200` | `ErrorBox`, emergency triage, abnormal results, delete |
| Warning, caution | `amber-800` | `amber-50`, `amber-200`/`300` | Imaging contrast checks, unmapped codes, low confidence |
| Success, normal | `emerald-700` | `emerald-50`, `emerald-200` | Saved, normal range, completed |
| AI | `indigo-700` (`#4338CA`) | `#F3F4FF`, `#C7CBFB` (`AIBox`) | Every AI draft (`AIMeta`, `Button variant="ai"`) |
| Main action | white on `brand-600` | | `Button` primary |

Colour never carries meaning alone: an abnormal value also has an arrow or a word, a warning has an icon and text.

### Text

| Role | Class | Contrast on white |
|---|---|---|
| Headings, main text | `text-slate-900` | 17:1 |
| Labels | `text-slate-700` | 10:1 |
| Secondary text | `text-slate-600` | 7.5:1 |
| Hints, dates, metadata | `text-slate-500` | 4.8:1, the lightest allowed for text |

`slate-400` and lighter are for borders, dividers and disabled controls only, never for text people need to read.

### Type scale

| Use | Class |
|---|---|
| Page title (`PageHeader`) | `text-2xl font-bold` |
| Card title (`Card`) | `text-sm font-semibold` |
| Body, inputs, buttons | `text-sm` |
| Labels, table metadata | `text-xs` |
| Badges, AI notes, hints | `text-[11px]` (the smallest size; nothing smaller for text people must read) |

Font: the system font stack in `src/app/globals.css` (`--font-sans`). It covers Arabic and Latin and
needs no download, which matters on slow mobile connections.

### Shape and space

- Radius: `rounded-lg` for inputs, buttons and small boxes; `rounded-xl` for cards; `rounded-full` for badges.
- Borders: `border-slate-200` (cards, inputs), `border-slate-100` (dividers inside a card).
- Page padding `p-4` on phones, `lg:p-8` on wide screens; card padding `p-5`; gaps `gap-2` to `gap-4`.
- Shadow: `shadow-sm` on cards only.
- Focus: inputs use `focus:ring-2 focus:ring-blue-500`; everything else gets the global blue outline
  from `globals.css`. Never remove a focus style without putting another in its place.

## Components (`src/components/ui.tsx`)

| Component | Use it for | Notes |
|---|---|---|
| `PageHeader` | The title of every page, with actions on the right | One per page; it is the page's `h1` |
| `Card` | A block of content with an optional title, icon and actions | The title is an `h2` |
| `Button` | Every action. Variants: `primary`, `secondary`, `danger`, `ghost`, `ai` | `loading` shows a spinner and disables it. An icon-only button needs `aria-label` |
| `Field` | A label around one input | Wraps the input in a `<label>`, so the two are tied |
| `inputCls` | The class for `input`, `select` and `textarea` | 16px text on phones (iOS zooms into smaller fields), 14px from `sm` up; 40px tall |
| `TableScroll` | Around any table with more than three or four columns | The table scrolls sideways inside its card on a phone; give a wide table a `min-w-[..rem]` so its columns don't crush |
| `Badge` | A short status (booked, urgent, normal) | Pass the meaning colours |
| `Loading` | While data loads | `role="status"`, so screen readers announce it |
| `ErrorBox` | An error message | `role="alert"`; renders nothing when there is no error |
| `Empty` | An empty list | Say what to do next, not only "nothing here" |
| `AIMeta` | Next to every AI output | Shows "AI draft", the model, the confidence and "Needs clinician review". Required by the AI rules |
| `Sources` | The records an AI answer is based on | |

The app frame (`src/components/shared/AppShell.tsx`) gives every portal its menu, language switch,
notifications, skip link and the `main` landmark. Pages render inside it and don't add their own frame.

## Phones, tablets and laptops

- Below 1024px (`lg`) the side menu becomes a drawer, and a bottom bar holds the portal's first four
  pages plus More, which opens the drawer. So put a portal's most used pages first in its `navItems`.
- From `lg` up the side menu is always on screen and stays put while the page scrolls.
- The top bar shows the current page's name from the menu, in the chosen language.
- Rows of buttons, chips and filters use `flex-wrap`, and side-by-side fields stack below `sm`
  (`flex-col sm:flex-row`, `grid sm:grid-cols-2`).
- Touch targets are at least 40px high. The frame pads for the notch and the home bar (`safe-area-inset`).
- `tests/e2e/responsive.spec.ts` opens every page of every portal on a 360px wide phone and fails if any
  page is wider than the screen, naming the element that sticks out.

## Arabic and right-to-left

- Text comes from `src/lib/i18n` (`t("key")`), and the language switch sets `<html lang dir>`.
- Use logical spacing (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`) rather than left and right, so a
  layout mirrors by itself in Arabic.
- Dates, times, phone numbers and codes inside Arabic text get `dir="ltr"`.
- See `docs/i18n.md`.

## Writing on screens

- Plain words, short sentences. Egyptian Arabic for patients, as in the rest of the app.
- Buttons say what they do ("Save hours", "Send to lab"), not "OK" or "Submit".
- An error says what happened and what to do next.
- AI text is always marked as a draft and never as a diagnosis.

## Checks

`npx eslint .` (jsx-a11y rules) and `tests/unit/a11y.test.ts` (names and labels) run on every push.
The browser tests check that no page is wider than a phone screen, in English and in Arabic.
Contrast and the look of a new screen are checked by eye against this page.
