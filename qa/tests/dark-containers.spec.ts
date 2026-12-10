import { expect, test } from "@playwright/test";
import { PROJECTS, darkContainers, prepare, setViewport, themeOf, visit } from "./helpers";

const PAGES = [
  { name: "home", path: "/" },
  { name: "case study", path: `/projects/${PROJECTS[0]}` },
  { name: "not found", path: "/a-page-that-does-not-exist" },
];

/**
 * The light theme must not render large dark CSS panels around text. The only
 * approved dark surfaces are the explicit inverse tokens, which opt in with
 * `data-dark-optin`; the site currently uses none, so this list is empty.
 */
for (const pageInfo of PAGES) {
  test(`no dark containers in light mode · ${pageInfo.name}`, async ({ page }) => {
    await prepare(page, "light");
    await setViewport(page, { name: "390", width: 390, height: 844, mobile: true });
    await visit(page, pageInfo.path);
    expect(await themeOf(page)).toBe("light");

    const containers = await darkContainers(page);
    expect(
      containers,
      `${pageInfo.name}: ${containers.length} large dark container(s) in light mode\n${JSON.stringify(containers, null, 2)}`,
    ).toEqual([]);
  });
}

test("no dark containers on the light desktop home", async ({ page }) => {
  await prepare(page, "light");
  await setViewport(page, { name: "1280", width: 1280, height: 800, mobile: false });
  await visit(page, "/");
  const containers = await darkContainers(page);
  expect(
    containers,
    `home desktop: ${containers.length} large dark container(s) in light mode\n${JSON.stringify(containers, null, 2)}`,
  ).toEqual([]);
});

test("the dark theme actually paints a dark page", async ({ page }) => {
  await prepare(page, "dark");
  await setViewport(page, { name: "390", width: 390, height: 844, mobile: true });
  await visit(page, "/");
  const bg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const match = bg.match(/rgba?\(([^)]+)\)/);
  expect(match, `unexpected background colour: ${bg}`).not.toBeNull();
  const [r, g, b] = match![1].split(/[\s,/]+/).map(Number);
  expect(r + g + b).toBeLessThan(120);
});
