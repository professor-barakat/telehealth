import { expect, test, type Page } from "@playwright/test";
import { DOCTOR, PATIENT } from "./helpers";

// Layout checks on a small Android phone and on a laptop screen. The main thing a phone
// shows badly is a page wider than the screen (sideways scrolling), so every page of every
// portal is opened and measured, in English and, for the patient, in Arabic (right to left).

const PORTALS: { who: string; email: string; pages: string[] }[] = [
  { who: "patient", email: PATIENT, pages: ["dashboard", "appointments", "intake", "documents", "labs", "consultation", "history", "assistant", "settings"].map((p) => `/patient/${p}`) },
  { who: "doctor", email: DOCTOR, pages: ["dashboard", "patients", "brief", "consultation", "soap", "prescription", "labs", "follow-up", "settings"].map((p) => `/doctor/${p}`) },
  { who: "lab desk", email: "lab.desk@nilelab.demo", pages: ["/lab/dashboard", "/lab/settings"] },
  { who: "lab collector", email: "collector@nilelab.demo", pages: ["/lab/dashboard"] },
  { who: "nurse", email: "nurse.nadia@hospital.com", pages: ["/clinic/today"] },
  { who: "admin", email: "admin@hospital.com", pages: ["dashboard", "users", "roles", "departments", "organizations", "patients", "payments", "reports", "import", "ai-monitor", "audit", "settings"].map((p) => `/admin/${p}`) },
];

async function signInByApi(page: Page, email: string) {
  const r = await page.request.post("/api/auth/login", { data: { email, password: "Demo@1234" } });
  expect(r.status(), `sign-in for ${email}`).toBe(200);
}

/** How far the page sticks out past the screen, and the outermost elements that cause it. */
async function overflow(page: Page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out = (r: DOMRect) => r.right > vw + 1 || r.left < -1;
    const scrollsOrClips = (el: Element | null) => {
      for (let p = el; p && p !== document.body; p = p.parentElement) {
        if (getComputedStyle(p).overflowX !== "visible") return true;
      }
      return false;
    };
    const extra = document.documentElement.scrollWidth - vw;
    const culprits: string[] = [];
    if (extra > 1) {
      for (const el of Array.from(document.querySelectorAll("body *"))) {
        if (el.closest("#app-sidebar")) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !out(r)) continue;
        if (el.parentElement && out(el.parentElement.getBoundingClientRect())) continue; // keep the outermost one
        if (scrollsOrClips(el.parentElement)) continue;
        const cls = (el.getAttribute("class") ?? "").split(/\s+/).slice(0, 4).join(".");
        const text = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
        culprits.push(`<${el.tagName.toLowerCase()}${cls ? "." + cls : ""}> "${text}" ${Math.round(r.left)}..${Math.round(r.right)}`);
        if (culprits.length >= 4) break;
      }
    }
    return { extra, culprits };
  });
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(250);
}

test.describe("on a phone (360 × 740)", () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

  test("no page is wider than the screen, in any portal", async ({ browser }) => {
    test.setTimeout(240_000);
    const problems: string[] = [];
    for (const portal of PORTALS) {
      const context = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
      const page = await context.newPage();
      await signInByApi(page, portal.email);
      for (const path of portal.pages) {
        await page.goto(path);
        await settle(page);
        const o = await overflow(page);
        if (o.extra > 1) problems.push(`${portal.who} ${path}: ${o.extra}px too wide\n    ${o.culprits.join("\n    ")}`);
      }
      await context.close();
    }
    for (const path of ["/", "/login", "/register"]) {
      const context = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true });
      const page = await context.newPage();
      await page.goto(path);
      await settle(page);
      const o = await overflow(page);
      if (o.extra > 1) problems.push(`signed out ${path}: ${o.extra}px too wide\n    ${o.culprits.join("\n    ")}`);
      await context.close();
    }
    expect(problems, problems.join("\n")).toEqual([]);
  });

  test("the patient pages fit the screen in Arabic too", async ({ page }) => {
    test.setTimeout(120_000);
    await signInByApi(page, PATIENT);
    await page.goto("/patient/dashboard");
    await settle(page); // wait for the page to be live before pressing the switch
    await page.getByRole("button", { name: "عربي" }).click(); // the switch is remembered for the next pages
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const problems: string[] = [];
    for (const path of PORTALS[0].pages) {
      await page.goto(path);
      await settle(page);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      const o = await overflow(page);
      if (o.extra > 1) problems.push(`${path} (Arabic): ${o.extra}px too wide\n    ${o.culprits.join("\n    ")}`);
    }
    expect(problems, problems.join("\n")).toEqual([]);
  });

  test("the bottom bar reaches the main pages and opens the full menu", async ({ page }) => {
    await signInByApi(page, PATIENT);
    await page.goto("/patient/dashboard");
    const bar = page.getByRole("navigation", { name: "Quick navigation" });
    await expect(bar).toBeInViewport();
    await bar.getByRole("link", { name: "My appointments" }).click();
    await expect(page).toHaveURL(/\/patient\/appointments/);
    await expect(bar.getByRole("link", { name: "My appointments" })).toHaveAttribute("aria-current", "page");
    // The top bar names the page in words, not by its address.
    await expect(page.locator("header").getByText("My appointments")).toBeVisible();

    const settings = page.locator("#app-sidebar").getByRole("link", { name: "Settings" });
    await expect(settings).not.toBeInViewport();
    await bar.getByRole("button", { name: "More" }).click();
    await expect(settings).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(settings).not.toBeInViewport();

    // Form fields are at least 16px on a phone, so iOS doesn't zoom in on them.
    const sizes = await page.locator("main").locator("input:visible, select:visible, textarea:visible")
      .evaluateAll((els) => els.filter((e) => !["checkbox", "radio", "range", "file"].includes((e as HTMLInputElement).type)).map((e) => parseFloat(getComputedStyle(e).fontSize)));
    expect(sizes.length).toBeGreaterThan(0);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
  });
});

test.describe("on a laptop (1280 × 800)", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("the side menu is always there and there is no bottom bar", async ({ page }) => {
    await signInByApi(page, DOCTOR);
    await page.goto("/doctor/prescription");
    await expect(page.getByRole("navigation", { name: "Quick navigation" })).toBeHidden();
    const link = page.locator("#app-sidebar").getByRole("link", { name: "Prescriptions" });
    await expect(link).toBeInViewport();
    await expect(link).toHaveAttribute("aria-current", "page");
    // The side menu stays on screen when a long page scrolls.
    await page.mouse.wheel(0, 2000);
    await expect(page.locator("#app-sidebar").getByRole("link", { name: "Today's appointments" })).toBeInViewport();
    const o = await overflow(page);
    expect(o.extra, o.culprits.join("\n")).toBeLessThanOrEqual(1);
  });
});
