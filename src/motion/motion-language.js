import { gsap } from "gsap";

/**
 * Calm × Sharp editorial archival motion language.
 * One easing family, multiples of a compact timing unit, transform + opacity only.
 */
export const MOTION_SPEC = Object.freeze({
  easeOut: "power3.out",
  easeIn: "power2.in",
  duration: Object.freeze({
    micro: 0.14,
    base: 0.24,
    view: 0.2,
    hero: 0.34,
  }),
  stagger: Object.freeze({
    step: 0.035,
    maxAmount: 0.22,
  }),
  travel: Object.freeze({
    cardY: 12,
    panelY: 8,
    scaleFrom: 0.985,
  }),
});

const NOOP = () => {};

/**
 * Resolve the effective motion level (`"full" | "reduced" | "off"`) from the nearest
 * `[data-motion]` window root, falling back to OS `prefers-reduced-motion`.
 */
export function resolveMotionLevel(element) {
  const stamped = element?.closest?.("[data-motion]")?.dataset?.motion;
  if (stamped === "full" || stamped === "reduced" || stamped === "off") return stamped;
  const reduced = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  return reduced ? "off" : "full";
}

/**
 * Run GSAP animations scoped to `rootEl` and return a cleanup function that reverts the context.
 */
export function createScopedMotion(rootEl, fn) {
  if (!rootEl || typeof fn !== "function") return NOOP;
  const ctx = gsap.context(() => fn({ gsap, spec: MOTION_SPEC, level: resolveMotionLevel(rootEl) }), rootEl);
  return () => ctx.revert();
}

/**
 * Subtle Calm × Sharp reveal for view switches and drawers.
 */
export function animateViewPanel(rootEl, targetEl = rootEl) {
  const el = targetEl ?? rootEl;
  if (!el) return NOOP;
  const level = resolveMotionLevel(el);
  if (level === "off") return NOOP;

  const ctx = gsap.context(() => {
    if (level === "reduced") {
      gsap.fromTo(
        el,
        { opacity: 0 },
        {
          opacity: 1,
          duration: MOTION_SPEC.duration.micro,
          ease: MOTION_SPEC.easeOut,
          clearProps: "opacity",
          overwrite: "auto",
        },
      );
      return;
    }

    gsap.fromTo(
      el,
      { autoAlpha: 0, y: MOTION_SPEC.travel.panelY },
      {
        autoAlpha: 1,
        y: 0,
        duration: MOTION_SPEC.duration.view,
        ease: MOTION_SPEC.easeOut,
        clearProps: "transform,opacity,visibility",
        overwrite: "auto",
      },
    );
  }, rootEl ?? el);

  return () => ctx.revert();
}
