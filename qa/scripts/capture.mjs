#!/usr/bin/env node
/**
 * Capture the evidence images used by qa/REPORT.md.
 *
 * Usage:
 *   node qa/scripts/capture.mjs                 # after build, http://127.0.0.1:3100
 *   QA_LABEL=before QA_BASE_URL=http://127.0.0.1:3200 node qa/scripts/capture.mjs
 *
 * Motion and the first-visit intro are disabled through prefers-reduced-motion,
 * exactly as in the Playwright suite, so the images are comparable.
 */
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.QA_BASE_URL ?? "http://127.0.0.1:3100";
const LABEL = process.env.QA_LABEL ?? "after";
const OUT = `qa/artifacts/screenshots/${LABEL}`;

const SHOTS = [
  { name: "home-320-light", path: "/", theme: "light", width: 320, height: 568 },
  { name: "home-390-light", path: "/", theme: "light", width: 390, height: 844, fullPage: true },
  { name: "home-390-dark", path: "/", theme: "dark", width: 390, height: 844 },
  { name: "home-430-light", path: "/", theme: "light", width: 430, height: 932 },
  { name: "home-768-light", path: "/", theme: "light", width: 768, height: 1024 },
  { name: "home-1280-light", path: "/", theme: "light", width: 1280, height: 800 },
  { name: "home-1920-dark", path: "/", theme: "dark", width: 1920, height: 1080 },
  { name: "case-390-light", path: "/projects/tenant-feedback-portal", theme: "light", width: 390, height: 844, fullPage: true },
  { name: "case-390-dark", path: "/projects/tenant-feedback-portal", theme: "dark", width: 390, height: 844 },
  { name: "case-1280-light", path: "/projects/tenant-feedback-portal", theme: "light", width: 1280, height: 800 },
  { name: "journey-390-light", path: "/#request-journey", theme: "light", width: 390, height: 844 },
];

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ reducedMotion: "reduce", colorScheme: "light" });

for (const shot of SHOTS) {
  const page = await context.newPage();
  await page.setViewportSize({ width: shot.width, height: shot.height });
  await page.addInitScript((theme) => {
    try {
      window.localStorage.setItem("portfolio-theme", theme);
      window.sessionStorage.setItem("portfolioIntroPlayed", "1");
    } catch {}
  }, shot.theme);
  await page.goto(`${BASE}${shot.path}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("h1");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
  if (shot.name.startsWith("journey-")) {
    await page.locator("#request-journey").scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
  }
  await page.screenshot({
    path: `${OUT}/${shot.name}.png`,
    fullPage: Boolean(shot.fullPage),
    animations: "disabled",
    caret: "hide",
  });
  console.log(`✓ ${OUT}/${shot.name}.png`);
  await page.close();
}

// Stateful shots: the menu and the command sheet.
{
  const page = await context.newPage();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem("portfolio-theme", "light");
      window.sessionStorage.setItem("portfolioIntroPlayed", "1");
    } catch {}
  });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("h1");
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/menu-390-light.png`, animations: "disabled" });
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  await page.waitForSelector(".command-shell");
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/palette-390-light.png`, animations: "disabled" });
  await page.close();
}

await browser.close();
console.log(`\nScreenshots written to ${OUT}`);
