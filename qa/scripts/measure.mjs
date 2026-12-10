#!/usr/bin/env node
/**
 * Measure the regressions for qa/REPORT.md.
 *
 * Runs the same rules as the Playwright suite and writes a JSON + table with
 * before/after counts:
 *   QA_LABEL=before QA_BASE_URL=http://127.0.0.1:3200 node qa/scripts/measure.mjs
 *   node qa/scripts/measure.mjs
 *
 * The checks are self-contained page functions (they must serialise into the
 * browser), deliberately mirroring qa/tests/helpers.ts.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.QA_BASE_URL ?? "http://127.0.0.1:3100";
const LABEL = process.env.QA_LABEL ?? "after";

const CASES = [
  { page: "home", path: "/", theme: "light", width: 390, height: 844, mobile: true },
  { page: "home", path: "/", theme: "dark", width: 390, height: 844, mobile: true },
  { page: "home", path: "/", theme: "light", width: 1280, height: 800, mobile: false },
  { page: "home", path: "/", theme: "dark", width: 1280, height: 800, mobile: false },
  { page: "case", path: "/projects/tenant-feedback-portal", theme: "light", width: 390, height: 844, mobile: true },
  { page: "case", path: "/projects/tenant-feedback-portal", theme: "dark", width: 390, height: 844, mobile: true },
  { page: "404", path: "/a-page-that-does-not-exist", theme: "light", width: 390, height: 844, mobile: true },
  { page: "404", path: "/a-page-that-does-not-exist", theme: "dark", width: 390, height: 844, mobile: true },
];

const overflow = () => {
  const describe = (el) => {
    const parts = [el.tagName.toLowerCase()];
    if (el.id) parts.push(`#${el.id}`);
    const cls = (el.getAttribute("class") ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 3);
    if (cls.length) parts.push(`.${cls.join(".")}`);
    return parts.join("");
  };
  const viewport = window.innerWidth;
  const clipped = (el) => {
    let node = el.parentElement;
    while (node && node !== document.documentElement) {
      const style = getComputedStyle(node);
      if (/(auto|scroll|hidden|clip)/.test(`${style.overflowX} ${style.overflow}`)) return true;
      node = node.parentElement;
    }
    return false;
  };
  const offenders = [];
  document.querySelectorAll("body *").forEach((el) => {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return;
    if (style.position === "fixed") return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    if (rect.right <= viewport + 1 && rect.left >= -1) return;
    if (clipped(el)) return;
    if (rect.width > viewport + 1 && rect.left < -1) return;
    offenders.push({ selector: describe(el), right: Math.round(rect.right), width: Math.round(rect.width) });
  });
  return {
    documentScrollWidth: document.documentElement.scrollWidth,
    innerWidth: viewport,
    offenders: offenders.slice(0, 10),
  };
};

const contrast = () => {
  const parse = (input) => {
    const rgb = input.match(/rgba?\(([^)]+)\)/);
    if (rgb) {
      const p = rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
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
  const composite = (top, bottom) => {
    const a = top.a + bottom.a * (1 - top.a);
    if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
    return {
      r: (top.r * top.a + bottom.r * bottom.a * (1 - top.a)) / a,
      g: (top.g * top.a + bottom.g * bottom.a * (1 - top.a)) / a,
      b: (top.b * top.a + bottom.b * bottom.a * (1 - top.a)) / a,
      a,
    };
  };
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = (c) => 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
  const ratio = (a, b) => {
    const l1 = lum(a);
    const l2 = lum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const describe = (el) => {
    const parts = [el.tagName.toLowerCase()];
    if (el.id) parts.push(`#${el.id}`);
    const cls = (el.getAttribute("class") ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 2);
    if (cls.length) parts.push(`.${cls.join(".")}`);
    return parts.join("");
  };

  const htm = document.documentElement;
  const fallback = parse(getComputedStyle(htm).backgroundColor) ?? { r: 255, g: 255, b: 255, a: 1 };
  const violations = [];
  const seen = new Set();
  let checked = 0;
  let unverifiable = 0;

  Array.from(document.querySelectorAll("body *")).forEach((el) => {
    if (el.closest('[aria-hidden="true"], .sr-only, [data-contrast-ignore]')) return;
    if (["SCRIPT", "STYLE", "NOSCRIPT", "OPTION", "OPTGROUP", "TEMPLATE"].includes(el.tagName)) return;
    if (el.closest("[disabled], [aria-disabled='true']")) return;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return;
    if (style.backgroundClip === "text" || style.getPropertyValue("-webkit-text-fill-color") === "transparent") return;
    const isText = el instanceof SVGTextElement;
    const text = isText
      ? (el.textContent ?? "").trim()
      : Array.from(el.childNodes)
          .filter((n) => n.nodeType === Node.TEXT_NODE)
          .map((n) => n.textContent ?? "")
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
    if (!text) return;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const fg = parse(isText ? style.getPropertyValue("fill") : style.color);
    if (!fg || fg.a === 0) return;

    let opacity = 1;
    let node = el;
    while (node && node !== htm) {
      opacity *= Number(getComputedStyle(node).opacity);
      node = node.parentElement;
    }
    if (opacity < 0.1) return;

    const layers = [];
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
      return;
    }

    let background = fallback;
    for (let i = layers.length - 1; i >= 0; i -= 1) background = composite(layers[i], background);
    if (background.a < 1) background = composite(background, { r: 255, g: 255, b: 255, a: 1 });
    const size = Number.parseFloat(style.fontSize) || 16;
    const weight = Number.parseInt(style.fontWeight, 10) || 400;
    const required = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
    const value = ratio(fg.a < 1 ? composite(fg, background) : fg, background);
    checked += 1;
    const key = `${Math.round(value * 10)}|${style.color}|${size}`;
    if (value + 0.01 < required && !seen.has(key)) {
      seen.add(key);
      violations.push({
        selector: describe(el),
        text: text.slice(0, 70),
        ratio: Math.round(value * 100) / 100,
        required,
        size: Math.round(size * 10) / 10,
      });
    }
  });
  return { checked, unverifiable, violations };
};

const darks = () => {
  const parse = (input) => {
    const m = input.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
  };
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = (c) => 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
  const found = [];
  document.querySelectorAll("body *").forEach((el) => {
    if (el.closest("[data-theme='dark'], [data-dark-optin], .glitch, .flag-rule")) return;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return;
    const bg = parse(style.backgroundColor);
    if (!bg || bg.a < 0.6 || lum(bg) >= 0.18) return;
    const rect = el.getBoundingClientRect();
    if (rect.width < 120 || rect.height < 60 || rect.width * rect.height < 8000) return;
    if ((el.textContent ?? "").trim().length < 2) return;
    found.push({
      tag: el.tagName.toLowerCase(),
      className: (el.getAttribute("class") ?? "").slice(0, 90),
      background: style.backgroundColor,
    });
  });
  return found;
};

const taps = () => {
  const out = [];
  const targetRect = (el) => {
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
  document.querySelectorAll(
    "a[href], button, summary, select, textarea, input:not([type='hidden']), [role='button'], [role='option'], [role='menuitem']",
  ).forEach((el) => {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) < 0.1) return;
    if (style.pointerEvents === "none") return;
    if (el.matches("[disabled], [aria-hidden='true']") || el.closest("[aria-hidden='true']")) return;
    if (el instanceof HTMLInputElement && ["hidden", "file"].includes(el.type)) return;
    if (el.closest(".sr-only")) return;
    if (el instanceof HTMLAnchorElement && style.display === "inline" && el.closest("p")) return;
    const rect = targetRect(el);
    if (rect.width === 0 || rect.height === 0) return;
    if (rect.width >= 44 && rect.height >= 44) return;
    if (rect.bottom < 0 || rect.right < 0) return;
    out.push({
      tag: el.tagName.toLowerCase(),
      label: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 50),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    });
  });
  return out;
};

const browser = await chromium.launch();
const context = await browser.newContext({ reducedMotion: "reduce", colorScheme: "light" });
const results = [];

for (const item of CASES) {
  const page = await context.newPage();
  await page.setViewportSize({ width: item.width, height: item.height });
  await page.addInitScript((theme) => {
    try {
      window.localStorage.setItem("portfolio-theme", theme);
      window.sessionStorage.setItem("portfolioIntroPlayed", "1");
    } catch {}
  }, item.theme);
  await page.goto(`${BASE}${item.path}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("h1");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);

  const overflowReport = await page.evaluate(overflow);
  const contrastReport = await page.evaluate(contrast);
  const darkReport = item.theme === "light" ? await page.evaluate(darks) : [];
  const tapReport = item.mobile ? await page.evaluate(taps) : [];

  results.push({
    ...item,
    overflow: overflowReport,
    contrast: contrastReport,
    darkContainers: darkReport,
    tapTargets: tapReport,
  });
  await page.close();
}

await browser.close();

const summary = {
  label: LABEL,
  baseUrl: BASE,
  generatedAt: new Date().toISOString(),
  totals: {
    contrastViolations: results.reduce((sum, r) => sum + r.contrast.violations.length, 0),
    darkContainers: results.reduce((sum, r) => sum + r.darkContainers.length, 0),
    overflowPages: results.filter(
      (r) => r.overflow.documentScrollWidth > r.overflow.innerWidth + 1 || r.overflow.offenders.length,
    ).length,
    tapTargetViolations: results.reduce((sum, r) => sum + r.tapTargets.length, 0),
    measuredText: results.reduce((sum, r) => sum + r.contrast.checked, 0),
    unverifiableText: results.reduce((sum, r) => sum + r.contrast.unverifiable, 0),
  },
  results,
};

mkdirSync("qa/artifacts", { recursive: true });
writeFileSync(`qa/artifacts/audit-${LABEL}.json`, JSON.stringify(summary, null, 2));

console.log(`\n${LABEL.toUpperCase()} · ${BASE}\n`);
console.log("case                overflow  contrast  dark  taps");
for (const r of results) {
  const over = r.overflow.documentScrollWidth - r.overflow.innerWidth;
  console.log(
    `${r.page.padEnd(6)} ${r.theme.padEnd(6)} ${r.width.toString().padStart(4)}  ${`${over > 1 ? `+${over}px` : "ok"}`.padEnd(9)} ${String(r.contrast.violations.length).padEnd(8)} ${String(r.darkContainers.length).padEnd(5)} ${r.tapTargets.length}`,
  );
}
console.log("\ntotals:", summary.totals);
