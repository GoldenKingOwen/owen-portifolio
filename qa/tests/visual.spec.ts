import { test } from "@playwright/test";
import { PROJECTS, prepare, setViewport, visit } from "./helpers";

/**
 * Visual regression baselines live beside this file. They are intentionally
 * small in number: full-page snapshots of the phone and desktop home, plus one
 * case study. Run `npm run qa:update` after an intentional design change.
 *
 * The baselines are recorded in Chromium and named with the win32 suffix, so
 * CI runs on Windows. Layout and colour are audited in WebKit by the other
 * specs; snapshotting full pages there is slow and would duplicate the images.
 * Motion and the intro are disabled in `prepare`, so these images are stable.
 */
const SHOTS = [
  { name: "home-390-light", path: "/", theme: "light" as const, width: 390, height: 844 },
  { name: "home-390-dark", path: "/", theme: "dark" as const, width: 390, height: 844 },
  { name: "home-1280-light", path: "/", theme: "light" as const, width: 1280, height: 800 },
  { name: "home-1280-dark", path: "/", theme: "dark" as const, width: 1280, height: 800 },
  {
    name: "case-390-light",
    path: `/projects/${PROJECTS[0]}`,
    theme: "light" as const,
    width: 390,
    height: 844,
  },
];

for (const shot of SHOTS) {
  test(`visual baseline · ${shot.name}`, async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Snapshots are recorded in Chromium");
    test.setTimeout(180_000);
    await prepare(page, shot.theme);
    await setViewport(page, { name: shot.name, width: shot.width, height: shot.height, mobile: shot.width < 768 });
    await visit(page, shot.path);

    await test.expect(page).toHaveScreenshot(`${shot.name}.png`, {
      fullPage: true,
      animations: "disabled",
      caret: "hide",
      maxDiffPixelRatio: 0.02,
      timeout: 120_000,
    });
  });
}
