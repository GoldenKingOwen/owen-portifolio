import { expect, test } from "@playwright/test";
import { PROJECTS, THEMES, prepare, setViewport, themeOf, visit } from "./helpers";

const MOBILE = { name: "390", width: 390, height: 844, mobile: true };

test("mobile menu opens, locks scroll, and returns focus on Escape", async ({ page }) => {
  await prepare(page, "light");
  await setViewport(page, MOBILE);
  await visit(page, "/");

  const trigger = page.getByRole("button", { name: "Open menu" });
  await trigger.click();

  const dialog = page.locator("#mobile-menu-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Projects", exact: true })).toBeVisible();

  const state = await page.evaluate(() => {
    const el = document.querySelector<HTMLDialogElement>("#mobile-menu-dialog");
    return {
      open: el?.open ?? false,
      bodyOverflow: getComputedStyle(document.body).overflow,
      width: el?.getBoundingClientRect().width ?? 0,
      viewport: window.innerWidth,
      scrollLocked: document.body.style.overflow === "hidden",
    };
  });
  expect(state.open).toBe(true);
  expect(state.scrollLocked, "body scroll should be locked behind the menu").toBe(true);
  expect(state.width).toBeLessThanOrEqual(state.viewport + 1);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
  await expect(trigger).toBeFocused();
});

test("mobile menu fits a 320px screen", async ({ page }) => {
  await prepare(page, "dark");
  await setViewport(page, { name: "320", width: 320, height: 568, mobile: true });
  await visit(page, "/");
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.locator("#mobile-menu-dialog")).toBeVisible();

  const geometry = await page.evaluate(() => {
    const el = document.querySelector<HTMLDialogElement>("#mobile-menu-dialog");
    return {
      left: el?.getBoundingClientRect().left ?? -1,
      right: el?.getBoundingClientRect().right ?? -1,
      viewport: window.innerWidth,
      scrollWidth: el?.scrollWidth ?? 0,
      clientWidth: el?.clientWidth ?? 0,
    };
  });
  expect(geometry.left).toBeGreaterThanOrEqual(0);
  expect(geometry.right).toBeLessThanOrEqual(geometry.viewport + 1);
  expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.clientWidth + 1);
});

test("command palette opens as a bottom sheet on a phone", async ({ page }) => {
  await prepare(page, "light");
  await setViewport(page, MOBILE);
  await visit(page, "/");

  await page.keyboard.press("Control+k");
  const shell = page.locator(".command-shell");
  await expect(shell).toBeVisible();
  // cmdk points aria-labelledby at the dialog title, which wins over the
  // input's aria-label, so locate the search field by its visible placeholder.
  await expect(page.getByPlaceholder(/Search sections/)).toBeVisible();

  const box = await shell.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(MOBILE.width + 1);
  expect(box!.y).toBeGreaterThan(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(MOBILE.height + 1);

  await page.keyboard.press("Escape");
  await expect(shell).toBeHidden();
});

test("theme toggle switches the document theme", async ({ page }) => {
  await prepare(page, "light");
  await setViewport(page, MOBILE);
  await visit(page, "/");
  expect(await themeOf(page)).toBe("light");

  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const stored = await page.evaluate(() => window.localStorage.getItem("portfolio-theme"));
  expect(stored).toBe("dark");
});

test("the case-study contents list is collapsible on phones", async ({ page }) => {
  await prepare(page, "light");
  await setViewport(page, MOBILE);
  await visit(page, `/projects/${PROJECTS[0]}`);

  const details = page.locator("details", { hasText: "On this page" }).first();
  await expect(details).toBeVisible();
  await expect(details).not.toHaveAttribute("open", "");
  await details.locator("summary").click();
  await expect(details).toHaveAttribute("open", "");
  await expect(details.getByRole("link").first()).toBeVisible();
});

test("desktop keeps the sticky contents rail; mobile does not", async ({ page }) => {
  await prepare(page, "light");
  await setViewport(page, { name: "1280", width: 1280, height: 800, mobile: false });
  await visit(page, `/projects/${PROJECTS[0]}`);

  const desktopNav = page.locator("nav[aria-label='On this page']");
  await expect(desktopNav).toBeVisible();
  const position = await desktopNav.evaluate((el) => getComputedStyle(el).position);
  expect(position).toBe("sticky");

  const details = page.locator("details", { hasText: "On this page" }).first();
  await expect(details).toBeHidden();
});

test("service descriptions are open by default on touch layouts", async ({ page }) => {
  await prepare(page, "light");
  await setViewport(page, MOBILE);
  await visit(page, "/");

  const description = page.locator(".service-desc").first();
  await description.scrollIntoViewIfNeeded();
  const value = await description.evaluate((el) => {
    const style = getComputedStyle(el);
    return { rows: style.gridTemplateRows, opacity: style.opacity };
  });
  expect(value.opacity).toBe("1");
  expect(value.rows).not.toBe("0px");
});

for (const theme of THEMES) {
  test(`page header navigation is visible and legible · ${theme}`, async ({ page }) => {
    await prepare(page, theme);
    await setViewport(page, { name: "1280", width: 1280, height: 800, mobile: false });
    await visit(page, "/");
    const primary = page.getByRole("navigation", { name: "Primary" });
    await expect(primary).toBeVisible();
    await expect(primary.getByRole("link", { name: "Projects", exact: true })).toBeVisible();
  });
}
