import { expect, test } from "@playwright/test";
import {
  PROJECTS,
  THEMES,
  VIEWPORTS,
  expectNoHorizontalOverflow,
  prepare,
  setViewport,
  themeOf,
  visit,
} from "./helpers";

/**
 * Horizontal overflow is checked on the real rendered document, not by looking
 * for `overflow-x: hidden`. A per-element scan names the culprit when it fails.
 */
for (const theme of THEMES) {
  for (const viewport of VIEWPORTS) {
    test(`home has no horizontal overflow · ${theme} · ${viewport.name}`, async ({ page }) => {
      await prepare(page, theme);
      await setViewport(page, viewport);
      await visit(page, "/");
      expect(await themeOf(page)).toBe(theme);
      await expectNoHorizontalOverflow(page, `home ${theme} ${viewport.name}`);
    });
  }
}

const CASE_VIEWPORTS = VIEWPORTS.filter((viewport) =>
  ["320", "390", "768", "1280"].includes(viewport.name),
);

for (const theme of THEMES) {
  for (const viewport of CASE_VIEWPORTS) {
    test(`case study has no horizontal overflow · ${theme} · ${viewport.name}`, async ({ page }) => {
      await prepare(page, theme);
      await setViewport(page, viewport);
      await visit(page, `/projects/${PROJECTS[0]}`);
      await expectNoHorizontalOverflow(page, `case study ${theme} ${viewport.name}`);
    });
  }
}

test("long-form pages are stable after scrolling to the end", async ({ page }) => {
  await prepare(page, "light");
  await setViewport(page, VIEWPORTS[0]);
  await visit(page, `/projects/${PROJECTS[1]}`);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(400);
  await expectNoHorizontalOverflow(page, "case study scrolled to the end");
});
