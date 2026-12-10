export function scrollToSection(href: string, offset = 64) {
  const element = document.querySelector<HTMLElement>(href);
  if (!element) return;

  // The header sits below the notch on notched phones, so the anchor offset
  // must include the safe-area inset (zero everywhere else).
  const safeTop =
    Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--safe-top"),
    ) || 0;
  const clearance = offset + safeTop;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lenis = window.__portfolioLenis;
  if (lenis && !reduce) {
    lenis.scrollTo(element, { offset: -clearance, immediate: false });
    return;
  }

  const top = element.getBoundingClientRect().top + window.scrollY - clearance;
  window.scrollTo({ top, behavior: reduce ? "instant" : "smooth" });
}
