import { expect, test } from "@playwright/test";
import { PROJECTS, prepare, setViewport, smallTapTargets, visit } from "./helpers";

const MOBILE = { name: "390", width: 390, height: 844, mobile: true };

const PAGES = [
  { name: "home", path: "/" },
  { name: "case study", path: `/projects/${PROJECTS[0]}` },
  { name: "not found", path: "/a-page-that-does-not-exist" },
];

for (const theme of ["light", "dark"] as const) {
  for (const pageInfo of PAGES) {
    test(`tap targets ≥ 44×44 · ${pageInfo.name} · ${theme}`, async ({ page }) => {
      await prepare(page, theme);
      await setViewport(page, MOBILE);
      await visit(page, pageInfo.path);

      const targets = await smallTapTargets(page);
      expect(
        targets,
        `${pageInfo.name} ${theme}: ${targets.length} control(s) below 44×44\n${JSON.stringify(targets, null, 2)}`,
      ).toEqual([]);
    });
  }
}

test("tap targets in the open mobile menu", async ({ page }) => {
  await prepare(page, "light");
  await setViewport(page, MOBILE);
  await visit(page, "/");
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.locator("#mobile-menu-dialog")).toBeVisible();

  const targets = await smallTapTargets(page);
  expect(
    targets,
    `mobile menu: ${targets.length} control(s) below 44×44\n${JSON.stringify(targets, null, 2)}`,
  ).toEqual([]);
});

test("tap targets in the command palette", async ({ page }) => {
  await prepare(page, "light");
  await setViewport(page, MOBILE);
  await visit(page, "/");
  await page.keyboard.press("Control+k");
  await expect(page.locator(".command-shell")).toBeVisible();

  const targets = await smallTapTargets(page);
  expect(
    targets,
    `command palette: ${targets.length} control(s) below 44×44\n${JSON.stringify(targets, null, 2)}`,
  ).toEqual([]);
});
