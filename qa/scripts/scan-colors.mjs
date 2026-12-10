#!/usr/bin/env node
/**
 * Static colour guard.
 *
 * The theme system lives in `app/globals.css`. Components may only name
 * semantic tokens (`bg-surface`, `text-muted`, `border-line`, …); a raw colour
 * or a Tailwind literal (`text-white`, `bg-black`) bypasses the theme and is
 * how the light-mode regressions started. `bg-panel` is called out separately:
 * the panel is dark in light mode, so it is only legitimate on an element that
 * explicitly opts in with `data-dark-optin`.
 *
 * Generated raster assets (`app/icon.tsx`, `app/apple-icon.tsx`, `lib/og.tsx`)
 * are not DOM and are out of scope.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const SCAN_DIRS = ["components", "app"];
const SKIP_FILES = new Set([
  "app/icon.tsx",
  "app/apple-icon.tsx",
  "app/opengraph-image.tsx",
  "app/twitter-image.tsx",
  "app/projects/[slug]/opengraph-image.tsx",
  "app/projects/[slug]/twitter-image.tsx",
]);
const SKIP_DIRS = new Set(["node_modules", ".next", "qa", "public"]);

const RULES = [
  {
    id: "raw-hex",
    re: /#[0-9a-fA-F]{3,8}\b/,
    message: "raw hex colour — use a semantic token",
  },
  {
    id: "raw-rgb",
    re: /\b(?:rgba?|hsla?)\s*\(/,
    message: "raw rgb/hsl colour — use a semantic token or color-mix with tokens",
  },
  {
    id: "tailwind-black-white",
    re: /\b(?:text|bg|border|ring|fill|stroke|divide|shadow|outline|from|via|to|decoration|placeholder|caret|accent)-(?:white|black)(?:\/\d+)?\b/,
    message: "fixed black/white utility — use foreground/surface/inverse tokens",
  },
  {
    id: "panel-utility",
    re: /\b(?:bg|text|fill|stroke|border|ring|from|to)-panel(?:-[a-z]+)?\b/,
    message:
      "panel token is dark in the light theme — use surface/surface-2 (or add data-dark-optin for a deliberate inverse)",
  },
  {
    id: "named-colour",
    re: /\b(?:color|background|backgroundColor|borderColor|fill|stroke)\s*:\s*["'](?:white|black|red|blue|green|gray|grey|silver)["']/,
    message: "named CSS colour in a style object — use a semantic token",
  },
];

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) out.push(...walk(full));
    else if (/\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, " "))
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

const findings = [];
for (const dir of SCAN_DIRS) {
  for (const file of walk(join(ROOT, dir))) {
    const rel = relative(ROOT, file).replaceAll("\\", "/");
    if (SKIP_FILES.has(rel)) continue;
    const source = stripComments(readFileSync(file, "utf8"));
    source.split(/\r?\n/).forEach((line, index) => {
      for (const rule of RULES) {
        if (rule.re.test(line)) {
          findings.push({
            file: rel,
            line: index + 1,
            rule: rule.id,
            message: rule.message,
            source: line.trim().slice(0, 140),
          });
        }
      }
    });
  }
}

if (findings.length) {
  console.error(`\n✖ Colour guard found ${findings.length} hard-coded colour(s):\n`);
  for (const finding of findings) {
    console.error(`  ${finding.file}:${finding.line}  [${finding.rule}]`);
    console.error(`    ${finding.message}`);
    console.error(`    ${finding.source}\n`);
  }
  console.error(
    "Move the colour into app/globals.css as a token, then reference it with a semantic utility.\n",
  );
  process.exit(1);
}

console.log("✓ Colour guard: no hard-coded colours in components or app UI.");
