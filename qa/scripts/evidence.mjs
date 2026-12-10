#!/usr/bin/env node
/**
 * Capture the report evidence shown in qa/REPORT.md.
 *
 * These are viewport-sized section shots rather than full-page images so the
 * before/after pairs are readable in the report. Run them from the same
 * script for both builds:
 *
 *   QA_LABEL=before QA_BASE_URL=http://127.0.0.1:3200 node qa/scripts/evidence.mjs
 *   QA_LABEL=after  QA_BASE_URL=http://127.0.0.1:3100 node qa/scripts/evidence.mjs
 *
 * Motion and the first-visit intro are disabled through prefers-reduced-motion,
 * exactly as in the Playwright suite, so the pairs are comparable.
 */
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.QA_BASE_URL ?? "http://127.0.0.1:3100";
const LABEL = process.env.QA_LABEL ?? "after";
const OUT = `qa/evidence/${LABEL}`;

const SHOTS = [
  { name: "hero-390-light", width: 390, height: 844, theme: "light" },
  { name: "hero-390-dark", width: 390, height: 844, theme: "dark" },
  { name: "skills-390-light", width: 390, height: 844, theme: "light", section: "#skills" },
  { name: "projects-390-light", width: 390, height: 844, theme: "light", section: "#projects" },
  { name: "experience-390-light", width: 390, height: 844, theme: "light", section: "#experience" },
  { name: "journey-390-light", width: 390, height: 844, theme: "light", section: "#request-journey" },
  { name: "contact-390-light", width: 390, height: 844, theme: "light", section: "#contact" },
  { name: "hero-1280-light", width: 1280, height: 800, theme: "light" },
  { name: "case-390-light", width: 390, height: 844, theme: "light", path: "/projects/tenant-feedback-portal" },
  { name: "case-1280-light", width: 1280, height: 800, theme: "light", path: "/projects/tenant-feedback-portal" },
];

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ reducedMotion: "reduce", colorScheme: "light" });

async function open(shot) {
  const page = await context.newPage();
  await page.setViewportSize({ width: shot.width, height: shot.height });
  await page.addInitScript((theme) => {
    try {
      window.localStorage.setItem("portfolio-theme", theme);
      window.sessionStorage.setItem("portfolioIntroPlayed", "1");
    } catch {}
  }, shot.theme);
  await page.goto(`${BASE}${shot.path ?? "/"}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("h1");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  if (shot.section) {
    await page.locator(shot.section).scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -72));
    await page.waitForTimeout(250);
  }
  return page;
}

for (const shot of SHOTS) {
  const page = await open(shot);
  await page.screenshot({ path: `${OUT}/${shot.name}.png`, animations: "disabled", caret: "hide" });
  console.log(`✓ ${OUT}/${shot.name}.png`);
  await page.close();
}

// The two overlays in their phone presentation.
{
  const page = await open({ name: "menu", width: 390, height: 844, theme: "light" });
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/menu-390-light.png`, animations: "disabled" });
  console.log(`✓ ${OUT}/menu-390-light.png`);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  await page.waitForSelector(".command-shell");
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/palette-390-light.png`, animations: "disabled" });
  console.log(`✓ ${OUT}/palette-390-light.png`);
  await page.close();
}

await browser.close();
console.log(`\nEvidence written to ${OUT}`);
