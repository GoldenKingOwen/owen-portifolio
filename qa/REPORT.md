# Theming and mobile regression report

**Scope:** the light-theme legibility failures, the dark blocks that appeared in
light mode, phone layout/touch regressions and page-level horizontal overflow on
this portfolio. Content, copy, routes, metadata and the "Signal from Lilongwe"
art direction are unchanged.

**Baseline:** `b6cd4bb` (the commit before this work), built and served as a
production bundle.
**Fixed build:** the working tree described in this report, also built with
`next build --webpack` and served with `next start`.

Everything below was measured on rendered production output, not source code.
Motion is forced to `prefers-reduced-motion: reduce`, which is both a real
visitor path and what makes screenshots and layout deterministic.

---

## Results

Audited with `qa/scripts/measure.mjs` (Chromium, 390 and 1280, both themes,
home / case study / 404):

| Check | Before | After |
| --- | ---: | ---: |
| WCAG AA text-contrast failures | **14** | **0** |
| Dark containers in light mode | **22** | **0** |
| Pages with horizontal overflow | **2** | **0** |
| Controls below 44×44 px | **76** | **0** |
| Text nodes measured | 1,288 | 1,308 |

The Playwright suite then repeats these checks over the full matrix (320, 360,
375, 390, 412, 430, 768, 1280, 1920 and 844×390 landscape, both themes) in
Chromium and a WebKit iPhone profile. It fails the build on any new violation.

The worst single case was the phone home page at 390px: the document was
**732 px wide**, a **+342 px** horizontal scroll. The two light-mode home pages
carried 21 of the 22 dark blocks and all 14 contrast failures.

---

## Root causes and fixes

### 1. `bg-panel` was used as a neutral card colour

`--panel` is the deliberately dark inverse surface (`#14201f` in light mode,
essentially the same in dark). It was being used as the background for ordinary
content: the technology marquee, the request-journey panel and log, the project
media plate, the skills graph and others — 22 elements in total. Text inside
those blocks used `text-foreground` / `text-muted`, which resolve to dark ink in
light mode, so the result was dark-on-dark. Measured ratios were **1.0–2.98:1**
against the 4.5:1 minimum; the "Programming Languages" heading and the request
journey labels were effectively invisible.

Fix: ordinary surfaces now use `bg-surface` / `bg-surface-2`, which are light in
light mode and dark in dark mode. The inverse surface keeps its own semantic
names, `--surface-inverse` / `--text-on-inverse`, and any real dark panel must
opt in with `data-dark-optin`. The Playwright dark-container audit only accepts
an opt-in panel, so this class of bug cannot silently return.

The Tailwind `dark:` variant was also tied to the OS preference instead of the
toggle. It now follows `[data-theme="dark"]` only, so the two controls agree.

### 2. A fixed-width diagram forced the project grid wider than the phone

The request-journey SVG carried `min-w-[42rem]`. Inside the project sheet's grid
that made the track 716 px wide inside a 390 px viewport — the +342 px overflow,
and the reason the whole sticky project stack could be dragged sideways. Scaling
the 900-unit diagram down to 320 px would also have made its labels unreadable.

Fix: the desktop SVG is `w-full` and only rendered from 640 px up. Phones get a
two-column node list with the same labels and reading order. The marquee track
(also intrinsically wider than the page) is now inside an `overflow: clip`
wrapper, the hero horizon line stops overhanging at small widths, media is
capped at `max-width: 100%`, and long emails/URLs wrap. No `overflow-x: hidden`
was added to `html` or `body`; the audit proves the page is clean without it.

### 3. Hidden animation pre-states were real layout

Entrance animations started elements at a horizontal offset (`x: 30`) while
hidden. On a phone that hidden pre-state is still scrollable, and it fired before
the reveal. Motion is now vertical-only below 1024 px, and horizontal move
effects are limited to fine pointers.

### 4. Touch targets

The audit found 76 controls under 44×44 px: a 20 px-tall logo, 40 px palette and
menu buttons, 34 px project title links, 36 px journey controls, footer links
that were only as wide as their text, and a 37 px-wide back-to-top button. Sizes
are now explicit (`min-h-11`, `min-w-11`, `h-11 w-11`, `py-2`), and the footer
row gives both the link list and the button their own room.

Two audit rules were corrected so the number is honest: a `[tabindex="0"]`
element that is not interactive is not a tap target, and a stretched link
(`::after { inset: 0 }`) is measured by the card it covers, not by its one-line
text box.

### 5. Phone interaction and overlays

- The mobile menu was `100vw`, which is wider than the viewport whenever a
  scrollbar exists; it is now `100%` and `max-width: 100%`, with safe-area
  padding, scroll lock and focus return on Escape.
- The command palette was a centred 92vw dialog at `15vh`, which a phone
  keyboard covers. Below 640 px it is a bottom sheet with a capped list height
  and safe-area padding.
- The case-study contents list is collapsible on phones and stays a sticky rail
  on desktop.
- Service descriptions no longer hide behind hover; they are open by default on
  touch layouts.
- Lenis, the custom cursor, magnetics, portrait tilt and the horizontal entrance
  offsets are disabled on coarse pointers. Sticky project panels only apply from
  1024 px up.
- The first-visit intro overlay is skipped on coarse pointers and constrained
  connections so it cannot delay the phone LCP.
- The page header, dialogs and toast use safe-area insets, and dialogs use
  `100dvh` / `100svh` with `overscroll-behavior: contain`. The layout declares
  `viewport-fit=cover`, so those insets are real on notched phones, and anchor
  offsets add the top inset so sections do not land under the header.

### 6. Colour literals

Shadows, scrims and masks now use tokens (`--scrim`, `--mask-opaque`,
`color-mix()` against `--ink`). The only literal colours left are the Malawi
flag rule and brand marks in the icon assets. `npm run qa:colors` enforces this
statically for `app/` and `components/`.

---

## Evidence

Captured with `qa/scripts/evidence.mjs` against both builds, viewport-sized so
the pairs are readable.

### Phone home, light — the dark blocks and unreadable text

| Before (`b6cd4bb`) | After |
| --- | --- |
| ![Home at 390, before](evidence/before/hero-390-light.png) | ![Home at 390, after](evidence/after/hero-390-light.png) |

### Phone home, dark

| Before | After |
| --- | --- |
| ![Dark home at 390, before](evidence/before/hero-390-dark.png) | ![Dark home at 390, after](evidence/after/hero-390-dark.png) |

### Skills (dark panel in light mode)

| Before | After |
| --- | --- |
| ![Skills, before](evidence/before/skills-390-light.png) | ![Skills, after](evidence/after/skills-390-light.png) |

### Projects (overflow and dark media plate)

| Before | After |
| --- | --- |
| ![Projects, before](evidence/before/projects-390-light.png) | ![Projects, after](evidence/after/projects-390-light.png) |

### Experience

| Before | After |
| --- | --- |
| ![Experience, before](evidence/before/experience-390-light.png) | ![Experience, after](evidence/after/experience-390-light.png) |

### Request journey (fixed-width SVG, dark panel)

| Before | After |
| --- | --- |
| ![Request journey, before](evidence/before/journey-390-light.png) | ![Request journey, after](evidence/after/journey-390-light.png) |

### Contact

| Before | After |
| --- | --- |
| ![Contact, before](evidence/before/contact-390-light.png) | ![Contact, after](evidence/after/contact-390-light.png) |

### Phone menu

| Before | After |
| --- | --- |
| ![Mobile menu, before](evidence/before/menu-390-light.png) | ![Mobile menu, after](evidence/after/menu-390-light.png) |

### Command palette (now a bottom sheet)

| Before | After |
| --- | --- |
| ![Command palette, before](evidence/before/palette-390-light.png) | ![Command palette, after](evidence/after/palette-390-light.png) |

### Desktop home, light

| Before | After |
| --- | --- |
| ![Home at 1280, before](evidence/before/hero-1280-light.png) | ![Home at 1280, after](evidence/after/hero-1280-light.png) |

### Case study, phone

| Before | After |
| --- | --- |
| ![Case study at 390, before](evidence/before/case-390-light.png) | ![Case study at 390, after](evidence/after/case-390-light.png) |

---

## QA harness

```
qa/tests/helpers.ts                   viewport matrix, theme setup, audits
qa/tests/overflow.spec.ts             page/document width, scroll-end stability
qa/tests/contrast.spec.ts             rendered text contrast, both themes
qa/tests/dark-containers.spec.ts      dark blocks in light mode, dark-mode sanity
qa/tests/tap-targets.spec.ts          44×44 controls, open menu and palette
qa/tests/navigation.spec.ts           menu focus/scroll lock, palette sheet, TOC
qa/tests/visual.spec.ts               five win32 screenshot baselines
qa/scripts/scan-colors.mjs            static colour guard
qa/scripts/measure.mjs                before/after audit counts (JSON)
qa/scripts/capture.mjs                full-page evidence screenshots
qa/scripts/evidence.mjs               viewport section pairs used above
```

Commands:

```bash
npm run qa          # build, colour guard, full Chromium + WebKit suite
npm run qa:test     # colour guard and suite against an existing build
npm run qa:update   # re-record the visual baselines deliberately
npm run qa:colors   # static colour guard only
npm run qa:report   # full-page before/after screenshots
npm run qa:evidence # section screenshots used in this report
```

The suite runs 130 tests: 65 per browser, with the five Chromium visual
baselines skipped by the WebKit project (it covers those pages through the
layout and colour audits). CI runs on `windows-latest` because the visual
baselines are `-win32.png`; a Linux runner would look for `-linux.png` and fail
every screenshot. CI runs the colour guard, lint, build, installs Chromium and
WebKit, runs the suite and uploads `qa/artifacts` (traces, HTML report, failure
screenshots) with a 14-day retention.

To audit the pre-fix commit the same way:

```bash
git worktree add ../portfolio-before b6cd4bb
(cd ../portfolio-before && npm ci && npm run build && npm start -- --port 3200)
npm run build && npm start -- --port 3100
QA_LABEL=before QA_BASE_URL=http://127.0.0.1:3200 node qa/scripts/measure.mjs
QA_LABEL=after  QA_BASE_URL=http://127.0.0.1:3100 node qa/scripts/measure.mjs
```

---

## Lighthouse

Mobile Lighthouse 12.8.2, production build on `127.0.0.1:3100`, headless
Chrome with the default mobile emulation (simulated 4× CPU, slow 4G). Lab data
only; no field data is available. The
Windows host was noisy under that throttle, so this is the median of five runs.

| Category | Fixed build | Baseline `b6cd4bb` |
| --- | ---: | ---: |
| Performance | **37** (range 24–44) | 45 (range 35–51) |
| Accessibility | **93** | 93 |
| Best practices | **100** | 100 |
| SEO | **100** | 100 |

| Metric | Fixed build | Baseline |
| --- | ---: | ---: |
| First Contentful Paint | 2.3 s | 2.5 s |
| Largest Contentful Paint | 5.6 s | 4.8 s |
| Total Blocking Time | 5.0 s | 3.0 s |
| Cumulative Layout Shift | 0.08 | 0.08 |
| Speed Index | 7.1 s | 5.8 s |

The run-to-run spread is wide enough that the throttled medians should not be
read as a precise regression: an unthrottled pair taken under the same
conditions scored **82** for the fixed build and **79** for the baseline, with
TBT **430 ms** vs **510 ms**. The fixes add no client JavaScript; the score is
dominated by pre-existing hydration and ScrollTrigger work on a 13,400 px page,
not by the theme or mobile changes. LCP and TBT remain below Lighthouse's "good"
thresholds and are the next performance project, not a theming regression.

Accessibility is 93 in both builds for two pre-existing reasons:

- `color-contrast` flags the giant project numerals (`01`–`04`). They are
  `aria-hidden` decoration at 15% foreground, and the same information is
  exposed to assistive technology by the screen-reader text "Project 01 of 04".
  The contrast audit in this suite excludes hidden decoration; Lighthouse does
  not.
- `definition-list` flags the About stats `<dl>` because a screen-reader span
  sits inside one of its `<div>` wrappers. That markup predates this work.

Neither finding is a light-mode dark-panel failure, and the light-theme contrast
failures measured before this work are gone.

---

## Not verifiable here

These need physical devices and assistive technology; the browser suite cannot
prove them:

- **Real iOS Safari and Android Chrome**: the WebKit project uses an iPhone
  profile on desktop WebKit. It does not reproduce the notch/safe-area insets,
  the collapsing dynamic toolbar, the on-screen keyboard resizing the visual
  viewport, or real touch latency.
- **320 px on legacy hardware**: layout is verified at 320 CSS px, but not the
  performance of an older phone at that width.
- **VoiceOver / TalkBack**: focus order, live-region announcements and dialog
  semantics are asserted structurally in Playwright, not by listening to a
  screen reader.
- **OS-level reduced motion / increased contrast / forced colours**: these are
  emulated, not set on a device.
- **Lighthouse field metrics (CrUX)**: only a lab run is included.
- **Print and PDF output**: unaffected by this work and not re-checked.
