import test from "node:test";
import assert from "node:assert/strict";
import {
  clearSvelteViews,
  getSvelteView,
  hasSvelteView,
  registerSvelteView,
} from "../scripts/ui/svelte-bridge.js";
import { MOTION_SPEC, animateDisclosureGsap, resolveMotionLevel } from "../src/motion/motion-language.js";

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

    assert.equal(
      resolveMotionLevel({ closest: () => ({ dataset: { motion: "reduced" } }) }),
      "reduced",
    );
    assert.equal(
      resolveMotionLevel({ closest: () => ({ dataset: { motion: "off" } }) }),
      "off",
    );

    globalThis.matchMedia = () => ({ matches: true });
    assert.equal(resolveMotionLevel(null), "off");
  } finally {
    globalThis.matchMedia = prevMatchMedia;
  }
});

test("animateDisclosureGsap toggles is-collapsed immediately when motion is off and handles null safely", () => {
  const prevMatchMedia = globalThis.matchMedia;
  try {
    globalThis.matchMedia = () => ({ matches: true });
    const cleanupNull = animateDisclosureGsap(null, true);
    assert.equal(typeof cleanupNull, "function");
    cleanupNull();

    const classes = new Set(["is-collapsed"]);
    const el = {
      closest: () => ({ dataset: { motion: "off" } }),
      classList: {
        contains: (name) => classes.has(name),
        toggle: (name, force) => (force ? classes.add(name) : classes.delete(name)),
      },
    };
    animateDisclosureGsap(el, true);
    assert.equal(classes.has("is-collapsed"), false);
    animateDisclosureGsap(el, false);
    assert.equal(classes.has("is-collapsed"), true);
  } finally {
    globalThis.matchMedia = prevMatchMedia;
  }
});
