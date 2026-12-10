import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.QA_PORT ?? 3100);
const BASE_URL = process.env.QA_BASE_URL ?? `http://127.0.0.1:${PORT}`;
const SKIP_SERVER = Boolean(process.env.QA_BASE_URL);

/**
 * Regression QA for the theming and mobile work.
 *
 * The suite runs against a production build so the audit sees the same CSS,
 * fonts and hydration path a visitor gets. `npm run qa` builds first; CI does
 * the same. A running server can be reused locally, and QA_BASE_URL points the
 * suite at another origin (used to audit the pre-fix commit for the report).
 */
export default defineConfig({
  testDir: "./qa/tests",
  outputDir: "./qa/artifacts/test-results",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  // WebKit on Windows is slow to lay out the long home page (a single contrast
  // pass can take ~80s), so keep enough headroom for CI.
  timeout: 180_000,
  expect: { timeout: 10_000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: "./qa/artifacts/html-report", open: "never" }],
  ],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    colorScheme: "light",
  },
  webServer: SKIP_SERVER
    ? undefined
    : {
        command: `npm run start -- --port ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
        // Local machines may already have a compatible Chrome; CI uses the
        // browser that `playwright install chromium` provides.
        launchOptions: process.env.QA_CHROMIUM_PATH
          ? { executablePath: process.env.QA_CHROMIUM_PATH }
          : undefined,
      },
    },
    {
      name: "webkit-mobile",
      use: { ...devices["iPhone 13"] },
    },
  ],
});
