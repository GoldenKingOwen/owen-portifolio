import { expect, test } from "@playwright/test";
import { PROJECTS, THEMES, contrastAudit, prepare, setViewport, themeOf, visit } from "./helpers";

const PAGES = [
  { name: "home", path: "/" },
  { name: "case study", path: `/projects/${PROJECTS[0]}` },
  { name: "not found", path: "/a-page-that-does-not-exist" },
];

for (const theme of THEMES) {
  for (const pageInfo of PAGES) {
    test(`text contrast · ${pageInfo.name} · ${theme}`, async ({ page }) => {
      await prepare(page, theme);
      await setViewport(page, { name: "390", width: 390, height: 844, mobile: true });
      await visit(page, pageInfo.path);
      expect(await themeOf(page)).toBe(theme);

      const report = await contrastAudit(page);
      // The 404 is a short page; the content pages must audit a real sample.
      const minimum = pageInfo.name === "not found" ? 10 : 40;
      expect(
        report.checked,
        "the audit should have measured a meaningful amount of text",
      ).toBeGreaterThan(minimum);
      expect(
        report.violations,
        `${pageInfo.name} ${theme}: ${report.violations.length} contrast failures (${report.checked} measured, ${report.unverifiable} over imagery)\n${JSON.stringify(report.violations, null, 2)}`,
      ).toEqual([]);
    });
  }
}

for (const theme of THEMES) {
  test(`text contrast · home desktop · ${theme}`, async ({ page }) => {
    await prepare(page, theme);
    await setViewport(page, { name: "1280", width: 1280, height: 800, mobile: false });
    await visit(page, "/");
    const report = await contrastAudit(page);
    expect(report.checked).toBeGreaterThan(80);
    expect(
      report.violations,
      `home desktop ${theme}: ${report.violations.length} contrast failures (${report.checked} measured)\n${JSON.stringify(report.violations, null, 2)}`,
    ).toEqual([]);
  });
}

test("both themes resolve to different page colours", async ({ page }) => {
  await prepare(page, "light");
  await visit(page, "/");
  const light = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

  // Resolve the dark preference the way a returning visitor does: through the
  // inline pre-paint script. Toggling instead would make this assertion depend
  // on WebKit's view-transition frame, which can outlive the click.
  await prepare(page, "dark");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const dark = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

  expect(light).not.toBe(dark);
});
