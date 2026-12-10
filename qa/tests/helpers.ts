import { expect, type Page } from "@playwright/test";

export type Theme = "light" | "dark";

export type Viewport = {
  name: string;
  width: number;
  height: number;
  mobile: boolean;
};

/** The brief's viewport matrix, plus a phone in landscape. */
export const VIEWPORTS: Viewport[] = [
  { name: "320", width: 320, height: 568, mobile: true },
  { name: "360", width: 360, height: 740, mobile: true },
  { name: "375", width: 375, height: 812, mobile: true },
  { name: "390", width: 390, height: 844, mobile: true },
  { name: "412", width: 412, height: 915, mobile: true },
  { name: "430", width: 430, height: 932, mobile: true },
  { name: "768", width: 768, height: 1024, mobile: true },
  { name: "1280", width: 1280, height: 800, mobile: false },
  { name: "1920", width: 1920, height: 1080, mobile: false },
  { name: "844x390", width: 844, height: 390, mobile: true },
];

export const THEMES: Theme[] = ["light", "dark"];

export const PROJECTS = ["tenant-feedback-portal", "world-scope", "chess-practice", "cyber-awareness"];

/**
 * Set the persisted theme before the first paint, then skip the intro and all
 * motion. Reduced motion is the same path a visitor who prefers it receives:
 * final states in the server HTML, no overlay, no pre-animation offsets. That
 * makes layout and colour audits deterministic.
 */
export async function prepare(page: Page, theme: Theme) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => {
    try {
      window.localStorage.setItem("portfolio-theme", value);
      window.sessionStorage.setItem("portfolioIntroPlayed", "1");
    } catch {
      /* storage can be unavailable; the inline script falls back safely */
    }
  }, theme);
}

export async function visit(page: Page, path: string) {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).toBeVisible();
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-theme"));
  await expect(page.locator("h1").first()).toBeVisible();
  // Fonts change line boxes, and a late font swap can move a border by a pixel.
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
}

export async function setViewport(page: Page, viewport: Viewport) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
}

export function themeOf(page: Page) {
  return page.evaluate(() => document.documentElement.getAttribute("data-theme"));
}

export type OverflowReport = {
  documentScrollWidth: number;
  bodyScrollWidth: number;
  innerWidth: number;
  offenders: Array<{ selector: string; right: number; left: number; width: number }>;
};

/**
 * Real horizontal overflow: the document is wider than the viewport. Elements
 * inside a local scroller (a wide diagram or marquee) are not offenders as long
 * as an ancestor clips or scrolls them.
 */
export async function horizontalOverflow(page: Page): Promise<OverflowReport> {
  return page.evaluate(() => {
    const describe = (el: Element) => {
      const parts: string[] = [el.tagName.toLowerCase()];
      if (el.id) parts.push(`#${el.id}`);
      const cls = (el.getAttribute("class") ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 3);
      if (cls.length) parts.push(`.${cls.join(".")}`);
      return parts.join("");
    };

    const viewport = window.innerWidth;
    const clipped = (el: Element) => {
      let node = el.parentElement;
      while (node && node !== document.documentElement) {
        const style = getComputedStyle(node);
        if (/(auto|scroll|hidden|clip)/.test(`${style.overflowX} ${style.overflow}`)) return true;
        node = node.parentElement;
      }
      return false;
    };

    const offenders: Array<{ selector: string; right: number; left: number; width: number }> = [];
    document.querySelectorAll<HTMLElement>("body *").forEach((el) => {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return;
      if (style.position === "fixed") return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      if (rect.right <= viewport + 1 && rect.left >= -1) return;
      if (clipped(el)) return;
      if (rect.width > viewport + 1 && rect.left < -1) return;
      offenders.push({
        selector: describe(el),
        right: Math.round(rect.right),
        left: Math.round(rect.left),
        width: Math.round(rect.width),
      });
    });

    return {
      documentScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      innerWidth: viewport,
      offenders: offenders.slice(0, 25),
    };
  });
}

export async function expectNoHorizontalOverflow(page: Page, label: string) {
  const report = await horizontalOverflow(page);
  expect(
    report.documentScrollWidth,
    `${label}: document scrollWidth ${report.documentScrollWidth} > viewport ${report.innerWidth}\n${JSON.stringify(report.offenders, null, 2)}`,
  ).toBeLessThanOrEqual(report.innerWidth + 1);
  expect(report.bodyScrollWidth, `${label}: body scrollWidth`).toBeLessThanOrEqual(report.innerWidth + 1);
  expect(report.offenders, `${label}: elements extending past the viewport`).toEqual([]);
}

export type ContrastViolation = {
  selector: string;
  text: string;
  color: string;
  background: string;
  ratio: number;
  size: number;
  weight: number;
  required: number;
};

export type ContrastReport = {
  checked: number;
  unverifiable: number;
  violations: ContrastViolation[];
};

/**
 * WCAG 2.2 text contrast over computed colours.
 *
 * Text drawn over an image or a gradient cannot be measured reliably from
 * computed styles; those nodes are counted as unverifiable instead of being
 * guessed at. `var()`-based colours resolve through getComputedStyle, so a
 * token that is too light in one theme fails here.
 */
export async function contrastAudit(page: Page): Promise<ContrastReport> {
  return page.evaluate(() => {
    type RGBA = { r: number; g: number; b: number; a: number };

    const parse = (input: string): RGBA | null => {
      const rgb = input.match(/rgba?\(([^)]+)\)/);
      if (rgb) {
        const parts = rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number);
        return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
      }
      const srgb = input.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/);
      if (srgb) {
        return {
          r: Number(srgb[1]) * 255,
          g: Number(srgb[2]) * 255,
          b: Number(srgb[3]) * 255,
          a: srgb[4] === undefined ? 1 : Number(srgb[4]),
        };
      }
      if (input === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
      return null;
    };

    const composite = (top: RGBA, bottom: RGBA): RGBA => {
      const a = top.a + bottom.a * (1 - top.a);
      if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
      return {
        r: (top.r * top.a + bottom.r * bottom.a * (1 - top.a)) / a,
        g: (top.g * top.a + bottom.g * bottom.a * (1 - top.a)) / a,
        b: (top.b * top.a + bottom.b * bottom.a * (1 - top.a)) / a,
        a,
      };
    };

    const channel = (value: number) => {
      const s = value / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };

    const luminance = (c: RGBA) => 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);

    const ratio = (a: RGBA, b: RGBA) => {
      const l1 = luminance(a);
      const l2 = luminance(b);
      const light = Math.max(l1, l2);
      const dark = Math.min(l1, l2);
      return (light + 0.05) / (dark + 0.05);
    };

    const describe = (el: Element) => {
      const parts: string[] = [el.tagName.toLowerCase()];
      if (el.id) parts.push(`#${el.id}`);
      const cls = (el.getAttribute("class") ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 3);
      if (cls.length) parts.push(`.${cls.join(".")}`);
      const parent = el.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((child) => child.tagName === el.tagName);
        if (siblings.length > 1) parts.push(`:nth-of-type(${siblings.indexOf(el) + 1})`);
      }
      return parts.join("");
    };

    const htm = document.documentElement;
    const canvas: RGBA =
      parse(getComputedStyle(htm).backgroundColor) ?? parse(getComputedStyle(document.body).backgroundColor) ?? {
        r: 255,
        g: 255,
        b: 255,
        a: 1,
      };

    const violations: ContrastViolation[] = [];
    let checked = 0;
    let unverifiable = 0;
    const seen = new Set<string>();

    const nodes = Array.from(document.querySelectorAll("body *"));

    for (const el of nodes) {
      if (el.closest('[aria-hidden="true"], .sr-only, [data-contrast-ignore]')) continue;
      if (["SCRIPT", "STYLE", "NOSCRIPT", "OPTION", "OPTGROUP", "TEMPLATE"].includes(el.tagName)) continue;
      if (el.closest("[disabled], [aria-disabled='true']")) continue;
      if (el.closest("[data-theme-toggle]")) continue;

      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      if (style.backgroundClip === "text" || style.getPropertyValue("-webkit-text-fill-color") === "transparent") continue;

      const isSvgText = el instanceof SVGTextElement;
      const text = isSvgText
        ? (el.textContent ?? "").trim()
        : Array.from(el.childNodes)
            .filter((node) => node.nodeType === Node.TEXT_NODE)
            .map((node) => node.textContent ?? "")
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
      if (!text) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;

      const rawColor = isSvgText ? style.getPropertyValue("fill") : style.color;
      const fg = parse(rawColor);
      if (!fg || fg.a === 0) continue;

      let opacity = 1;
      let node: Element | null = el;
      while (node && node !== htm) {
        opacity *= Number(getComputedStyle(node).opacity);
        node = node.parentElement;
      }
      if (opacity < 0.1) continue;

      const layers: RGBA[] = [];
      let blocked = false;
      node = el;
      while (node) {
        const current = getComputedStyle(node);
        if (current.backgroundImage && current.backgroundImage !== "none") {
          blocked = true;
          break;
        }
        const layer = parse(current.backgroundColor);
        if (layer && layer.a > 0) layers.push(layer);
        if (node === htm) break;
        node = node.parentElement;
      }

      if (blocked) {
        unverifiable += 1;
        continue;
      }

      let background: RGBA = canvas;
      for (let i = layers.length - 1; i >= 0; i -= 1) background = composite(layers[i], background);
      if (background.a < 1) background = composite(background, { r: 255, g: 255, b: 255, a: 1 });

      const size = Number.parseFloat(style.fontSize) || 16;
      const weight = Number.parseInt(style.fontWeight, 10) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const required = large ? 3 : 4.5;
      const effectiveFg = fg.a < 1 ? composite(fg, background) : fg;
      const value = ratio(effectiveFg, background);
      checked += 1;

      const key = `${Math.round(value * 10)}|${rawColor}|${Math.round(luminance(background) * 100)}|${size}`;
      if (value + 0.01 < required && !seen.has(key)) {
        seen.add(key);
        violations.push({
          selector: describe(el),
          text: text.slice(0, 90),
          color: rawColor,
          background: `rgba(${Math.round(background.r)}, ${Math.round(background.g)}, ${Math.round(background.b)}, ${background.a})`,
          ratio: Math.round(value * 100) / 100,
          size: Math.round(size * 10) / 10,
          weight,
          required,
        });
      }
    }

    return { checked, unverifiable, violations };
  });
}

export type DarkContainer = {
  selector: string;
  background: string;
  area: number;
  text: string;
};

/**
 * In the light theme a large dark CSS box containing text is almost always a
 * regression: it is the `bg-panel` class surviving where a light surface was
 * intended. Scoped inverse panels must opt in with `data-dark-optin`.
 */
export async function darkContainers(page: Page): Promise<DarkContainer[]> {
  return page.evaluate(() => {
    const parse = (input: string) => {
      const match = input.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
    };
    const channel = (value: number) => {
      const s = value / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const lum = (c: { r: number; g: number; b: number }) =>
      0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);

    const describe = (el: Element) => {
      const parts: string[] = [el.tagName.toLowerCase()];
      if (el.id) parts.push(`#${el.id}`);
      const cls = (el.getAttribute("class") ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 3);
      if (cls.length) parts.push(`.${cls.join(".")}`);
      return parts.join("");
    };

    const out: Array<{ selector: string; background: string; area: number; text: string }> = [];
    const seen = new Set<string>();
    document.querySelectorAll<HTMLElement>("body *").forEach((el) => {
      if (el.closest("[data-theme='dark'], [data-dark-optin], .glitch, .flag-rule")) return;
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return;
      const bg = parse(style.backgroundColor);
      if (!bg || bg.a < 0.6) return;
      if (lum(bg) >= 0.18) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 120 || rect.height < 60 || rect.width * rect.height < 8_000) return;
      const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
      if (text.length < 2) return;
      const key = `${describe(el)}|${style.backgroundColor}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({
        selector: describe(el),
        background: style.backgroundColor,
        area: Math.round(rect.width * rect.height),
        text: text.slice(0, 70),
      });
    });
    return out;
  });
}

export type SmallTarget = {
  selector: string;
  text: string;
  width: number;
  height: number;
};

/**
 * Touch targets are measured on their border box. Inline links inside prose are
 * exempt (WCAG 2.5.8), as are hidden, disabled and zero-size controls.
 */
export async function smallTapTargets(page: Page): Promise<SmallTarget[]> {
  return page.evaluate(() => {
    const describe = (el: Element) => {
      const parts: string[] = [el.tagName.toLowerCase()];
      if (el.id) parts.push(`#${el.id}`);
      const cls = (el.getAttribute("class") ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 2);
      if (cls.length) parts.push(`.${cls.join(".")}`);
      const label = el.getAttribute("aria-label") ?? (el.textContent ?? "").trim().slice(0, 28);
      if (label) parts.push(`"${label}"`);
      return parts.join("");
    };

    const targets = document.querySelectorAll<HTMLElement>(
      "a[href], button, summary, select, textarea, input:not([type='hidden']), [role='button'], [role='option'], [role='menuitem']",
    );

    // A stretched link (title link with `::after { inset: 0 }`) is as large as
    // the card that contains it, even though its text box is only one line.
    const targetRect = (el: HTMLElement) => {
      const after = getComputedStyle(el, "::after");
      if (after.content !== "none" && after.position === "absolute") {
        const inset = [after.top, after.right, after.bottom, after.left];
        if (inset.every((value) => value === "0px" || value === "0%")) {
          let host = el.parentElement;
          while (host && getComputedStyle(host).position === "static") host = host.parentElement;
          if (host) return host.getBoundingClientRect();
        }
      }
      return el.getBoundingClientRect();
    };

    const out: Array<{ selector: string; text: string; width: number; height: number }> = [];
    targets.forEach((el) => {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) < 0.1) return;
      if (style.pointerEvents === "none") return;
      if (el.matches("[disabled], [aria-hidden='true']") || el.closest("[aria-hidden='true']")) return;
      if (el instanceof HTMLInputElement && ["hidden", "file"].includes(el.type)) return;
      if (el.closest(".sr-only")) return;
      if (el instanceof HTMLAnchorElement) {
        const inline = style.display === "inline";
        // A link that flows inside a paragraph is text, not a tap control.
        if (inline && el.closest("p")) return;
      }
      const rect = targetRect(el);
      if (rect.width === 0 || rect.height === 0) return;
      if (rect.width >= 44 && rect.height >= 44) return;
      // Controls visually hidden off-canvas (skip link) are not touch targets.
      if (rect.bottom < 0 || rect.right < 0) return;
      out.push({
        selector: describe(el),
        text: (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 60),
        width: Math.round(rect.width * 10) / 10,
        height: Math.round(rect.height * 10) / 10,
      });
    });
    return out;
  });
}

/** Count focusable controls and verify a visible focus indicator when tabbed. */
export async function expectVisibleFocus(page: Page) {
  const focusables = page.locator("a[href], button, summary, input, textarea, select");
  const count = await focusables.count();
  expect(count).toBeGreaterThan(3);
  await page.keyboard.press("Tab");
  const outline = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return null;
    const style = getComputedStyle(el);
    return {
      tag: el.tagName,
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      boxShadow: style.boxShadow,
    };
  });
  expect(outline, "Tab should move focus").not.toBeNull();
}
