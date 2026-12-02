import { effectiveMotion } from "../core/theme.js";

const THEME_FADE_MS = 280;
const themeFadeTimers = new WeakMap();

/** Temporarily animates surface/text/border colors when Foundry switches dark <-> light. */
function triggerThemeFade(element, motion) {
  if (motion === "off" || typeof element.classList?.add !== "function") return;
  clearTimeout(themeFadeTimers.get(element));
  element.classList.add("aim-theme-fade");
  const timer = setTimeout(() => {
    element.classList?.remove?.("aim-theme-fade");
    themeFadeTimers.delete(element);
  }, THEME_FADE_MS);
  timer?.unref?.();
  themeFadeTimers.set(element, timer);
}

/** Foundry puts the applications' colour scheme on each window, and the interface one on `body`. */
function schemeIsLight(element) {
  if (element.classList.contains("theme-light")) return true;
  if (element.classList.contains("theme-dark")) return false;
  return document.body.classList.contains("theme-light");
}

/** Fixed editorial tokens bound strictly to Foundry's colour scheme and OS/Foundry motion caps. */
export function stampTheme(element) {
  if (!element?.classList?.contains("bestiary-app")) return;
  const prevTheme = element.dataset.theme;
  const nextTheme = schemeIsLight(element) ? "parchment" : "night";
  const nextMotion = effectiveMotion("full", {
    reducedMotion: globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
    performanceLow: document.body.classList.contains("performance-low"),
  });
  if (prevTheme && prevTheme !== nextTheme) triggerThemeFade(element, nextMotion);
  element.dataset.theme = nextTheme;
  element.dataset.accent = "brass";
  element.dataset.tooltipClass = "bestiary-tooltip";
  element.dataset.density = "comfortable";
  element.dataset.coverSize = "medium";
  element.dataset.motion = nextMotion;
}

/** Restamps every open bestiary window, dialogs included, when Foundry's scheme or motion changes. */
export function restampAll() {
  for (const element of document.querySelectorAll(".bestiary-app")) stampTheme(element);
}

/**
 * Stamps each bestiary window as it renders, and tracks Foundry's colour scheme
 * (`.theme-light` / `.theme-dark` and `core.uiConfig`) plus OS reduced-motion.
 */
export function registerThemeRoot() {
  Hooks.on("renderApplicationV2", (application, element) => stampTheme(element));
  Hooks.on("updateSetting", (setting) => {
    if (setting?.key === "core.uiConfig") restampAll();
  });
  globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.addEventListener?.("change", restampAll);
  new MutationObserver(restampAll).observe(document.body, { attributes: true, attributeFilter: ["class"] });
}
