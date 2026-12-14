import test from "node:test";
import assert from "node:assert/strict";
import {
  clearSvelteViews,
  getSvelteView,
  hasSvelteView,
  registerSvelteView,
} from "../../scripts/ui/shared/svelte-bridge.js";
import {
  MOTION_SPEC,
  animateViewPanel,
  createScopedMotion,
  resolveMotionLevel,
} from "../../src/motion/motion-language.js";

test("svelte-bridge registers, looks up, and clears view mounters", () => {
  clearSvelteViews();
  assert.equal(hasSvelteView("bestiary-library"), false);
  assert.equal(getSvelteView("bestiary-library"), null);

  const mountFn = () => ({ update() {}, destroy() {} });
  registerSvelteView("bestiary-library", mountFn);

  assert.equal(hasSvelteView("bestiary-library"), true);
  assert.equal(getSvelteView("bestiary-library"), mountFn);

  clearSvelteViews();
  assert.equal(hasSvelteView("bestiary-library"), false);
});

test("svelte-bridge rejects invalid keys or non-function mounters", () => {
  assert.throws(() => registerSvelteView("", () => {}));
  assert.throws(() => registerSvelteView("valid", null));
});

test("MOTION_SPEC follows Calm x Sharp bounded invariants", () => {
  assert.equal(MOTION_SPEC.easeOut, "power3.out");
  assert.equal(MOTION_SPEC.easeIn, "power2.in");
  assert.ok(MOTION_SPEC.duration.micro > 0 && MOTION_SPEC.duration.micro < MOTION_SPEC.duration.base);
  assert.ok(MOTION_SPEC.stagger.maxAmount <= 0.3);
  assert.ok(MOTION_SPEC.travel.cardY <= 24);
});

test("resolveMotionLevel respects stamped data-motion and prefers-reduced-motion", () => {
  const prevMatchMedia = globalThis.matchMedia;
  try {
    globalThis.matchMedia = () => ({ matches: false });
    assert.equal(resolveMotionLevel(null), "full");

    assert.equal(resolveMotionLevel({ closest: () => ({ dataset: { motion: "reduced" } }) }), "reduced");
    assert.equal(resolveMotionLevel({ closest: () => ({ dataset: { motion: "off" } }) }), "off");

    globalThis.matchMedia = () => ({ matches: true });
    assert.equal(resolveMotionLevel(null), "off");
  } finally {
    globalThis.matchMedia = prevMatchMedia;
  }
});

test("animateViewPanel and createScopedMotion return safe no-op cleanups when motion is off or element is null", () => {
  const prevMatchMedia = globalThis.matchMedia;
  try {
    globalThis.matchMedia = () => ({ matches: true });
    const cleanupNull = animateViewPanel(null);
    assert.equal(typeof cleanupNull, "function");
    cleanupNull();

    const offEl = { closest: () => ({ dataset: { motion: "off" } }) };
    const cleanupOff = animateViewPanel(offEl);
    assert.equal(typeof cleanupOff, "function");
    cleanupOff();

    const cleanupScope = createScopedMotion(null, () => {});
    assert.equal(typeof cleanupScope, "function");
    cleanupScope();
  } finally {
    globalThis.matchMedia = prevMatchMedia;
  }
});
