// T-043 / T-059: browser tests. They run against a built app with the demo data:
//   npm run setup && npm run build && npm run e2e
// CI's e2e job does the same on a fresh database (.github/workflows/ci.yml).
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "tests/e2e",
  // One database, so one test at a time and in file order.
  fullyParallel: false,
  workers: 1,
  // No retries: a second run of the booking test would meet the first run's booking.
  retries: 0,
  timeout: 60_000,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "en-US",
    timezoneId: "Africa/Cairo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // A fake camera, so the video panel can start without a real device or a permission prompt.
        permissions: ["camera"],
        launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] },
      },
    },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    // The suite signs in more than 10 times a minute from one address, which the
    // sign-in rate limit would block. Rate limits are covered by unit tests and the
    // dynamic security scan instead.
    env: { RATE_LIMIT: "off" },
  },
});
