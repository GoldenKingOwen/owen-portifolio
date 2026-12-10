# Owen Matola — Portfolio

[Live portfolio](https://owen-portifolio.vercel.app)

<!-- TODO(owen): add the approved hero screenshot at docs/images/portfolio-hero.png, then embed it here. -->

## Signal from Lilongwe

A personal portfolio and résumé site built with Next.js App Router, React 19, TypeScript, Tailwind CSS v4, and GSAP. Its visual language pairs a field instrument panel with a notebook, using a rising-sun palette, editorial type, and lightweight motion.

## Design decisions

- **Formspree:** contact submissions go directly from the browser to Formspree, so the site does not need a server-side email service or stored email credentials.
- **Content in `/data`:** project, experience, education, skills, services, and site copy stay separate from presentation components and are rendered into the initial HTML.
- **Next.js App Router:** file-based project case studies, metadata, sitemap, robots rules, and server rendering live in the same routing system.
- **Progressive motion:** GSAP and ScrollTrigger enhance the page after render. Reduced-motion visitors and users on small or data-constrained devices retain the static layout and readable content.

## Getting started

Requires Node.js 20+ and npm.

```bash
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open http://localhost:3000. Set `NEXT_PUBLIC_SITE_URL` to the canonical origin. The contact form uses the Formspree endpoint in `components/Contact.tsx`.

## Motion and interaction

GSAP, `@gsap/react`, ScrollTrigger, and SplitText power scroll reveals and section motion. Lenis provides smooth scrolling when motion is allowed. `cmdk` powers the keyboard command palette, and `d3-force` lays out the optional skills constellation. The skills list and all section copy remain available in server-rendered HTML. Reduced motion, Save-Data, and mobile breakpoints turn off decorative motion or use static layouts.

## Adding a project

1. Add its verified copy, status, links, image path, and technology array in `data/projects.ts`.
2. Keep planned technologies and features in the explicitly planned fields; do not describe them as shipped.
3. Add a representative screenshot under `public/projects/` only when one is available. Without one, `ProjectPreview` renders a labelled blueprint plate instead of pretending to show the live interface.
4. Confirm the slug is included in the project display order in `components/Projects.tsx`. Its technology array also feeds the skills graph links.

## Accessibility and performance

- Page content and project write-ups render without client JavaScript.
- Motion respects `prefers-reduced-motion`; Lenis and decorative motion are disabled for reduced motion, touch, and Save-Data/slow connections.
- Skills use a keyboard-operable graph on suitable desktop settings and a readable list by default on mobile or reduced motion.
- Images declare responsive `sizes`; focus rings, live regions, labelled controls, and visible text provide non-visual paths through interactive sections.
- Lighthouse and screen-reader scores are not asserted here; re-run the manual QA workflow before release.

## Project structure

```
app/                 App Router pages, metadata, sitemap, robots, styles
components/          Page sections, UI, diagrams, command palette, motion
data/                Site, project, experience, education, and skill content
lib/                 GSAP setup, scrolling, metadata, and shared utilities
public/              Images, certificates, and CV download
types/               Shared TypeScript types
cv-src/              Source for the downloadable CV
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server with Webpack |
| `npm run lint` | Run ESLint |
| `npm run build` | Create a Webpack production build |
| `npm start` | Serve the production build |
| `npm run qa` | Build, then run the colour guard and the Playwright regression suite |
| `npm run qa:test` | Run the colour guard and Playwright against an existing build |
| `npm run qa:update` | Refresh the visual-regression baselines intentionally |
| `npm run qa:colors` | Static colour guard for components and app UI |
| `npm run qa:report` | Capture the before/after evidence screenshots in `qa/artifacts/screenshots` |

## Theming

Colour lives in one place: the custom properties in `app/globals.css`. The
`@theme inline` block maps them to Tailwind utilities (`bg-surface`,
`text-muted`, `border-line`, `bg-accent`, …), and `data-theme="light|dark"` on
`<html>` switches the values. The toggle persists the choice under
`portfolio-theme`; an inline script applies it before first paint.

Rules for new UI:

- Use semantic utilities (`bg-surface`, `bg-surface-2`, `text-foreground`,
  `text-muted`, `border-line`, `text-accent`). Do not add hex, `rgb()`,
  `text-white`, `bg-black`, or `bg-panel` in components.
- `--panel` is the deliberately dark inverse surface. It is not a neutral card
  colour: in the light theme it stays dark. A real inverse panel must opt in
  with `data-dark-optin` so the QA suite can distinguish it from a regression.
- `npm run qa:colors` enforces the static rules; the Playwright contrast,
  dark-container and overflow tests enforce the rendered result in both themes.

## Mobile and touch

Layouts are mobile-first and tested down to 320px.

- Page-level horizontal scrolling is never used as a fix. Wide content (the
  request diagram, the technology marquee) lives inside its own clipped or
  scrollable wrapper. On phones the request diagram is replaced by a readable
  node list.
- Controls are at least 44×44px. The mobile menu is a `<dialog>` with scroll
  lock, focus return and safe-area padding. The command palette becomes a
  bottom sheet below 640px.
- Motion is pointer-aware: Lenis, the custom cursor, magnetics, tilt and
  horizontal entrance offsets are disabled on coarse pointers. Sticky project
  panels only apply at 1024px and above.
- The first-visit console is skipped on coarse pointers and constrained
  connections, so it cannot delay the phone LCP.
- Long words, emails and links wrap; media is capped at `max-width: 100%`.

## Visual QA

The suite lives in `qa/`:

```
qa/tests/helpers.ts        viewport matrix, theme setup, audit functions
qa/tests/*.spec.ts         overflow, contrast, dark containers, tap targets, navigation, visuals
qa/scripts/scan-colors.mjs static colour guard
qa/scripts/capture.mjs     evidence screenshots
qa/artifacts/              traces, HTML report, screenshots (gitignored)
qa/REPORT.md               findings, root causes and before/after evidence
```

Playwright runs Chromium and a WebKit mobile profile against the production
build. Every audit runs in both themes; the viewport matrix is 320, 360, 375,
390, 412, 430, 768, 1280, 1920 and 844×390 landscape. Tests force
`prefers-reduced-motion: reduce`, which is also a real visitor path and makes
layout and colour deterministic. Visual baselines are five Chromium snapshots
(`-win32.png`), so CI runs on Windows; WebKit skips the snapshot spec and covers
the same pages through the layout and colour audits. CI installs both browsers,
runs the suite and uploads `qa/artifacts`.

Set `QA_BASE_URL` to audit another origin, and `QA_CHROMIUM_PATH` to use an
existing Chrome build on a machine where Playwright's bundled Chromium is not
available.
