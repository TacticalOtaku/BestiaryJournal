import test from "node:test";
import assert from "node:assert/strict";

import {
  COVER_SIZES,
  effectiveMotion,
  normalizeAccent,
  normalizeCoverSize,
  resolveTheme,
} from "../scripts/core/theme.js";
import { stampTheme } from "../scripts/foundry/theme-root.js";

test("«Авто» follows Foundry's scheme, anything unknown is night", () => {
  assert.equal(resolveTheme("auto", true), "parchment");
  assert.equal(resolveTheme("auto", false), "night");
  assert.equal(resolveTheme("parchment", false), "parchment");
  assert.equal(resolveTheme("bogus", true), "night");
  assert.equal(normalizeAccent("rose"), "rose");
  assert.equal(normalizeAccent("teal"), "brass");
});

test("the system and Foundry cap motion, the user's choice holds under the cap", () => {
  assert.equal(effectiveMotion("full"), "full");
  assert.equal(effectiveMotion("full", { reducedMotion: true }), "off");
  assert.equal(effectiveMotion("full", { performanceLow: true }), "reduced");
  assert.equal(effectiveMotion("off", { performanceLow: true }), "off");
  assert.equal(effectiveMotion("bogus"), "full");
});

test("stampTheme binds fixed tokens and follows Foundry light/dark scheme", () => {
  assert.deepEqual(COVER_SIZES, ["small", "medium", "large"]);
  assert.equal(normalizeCoverSize("small"), "small");
  assert.equal(normalizeCoverSize("large"), "large");
  assert.equal(normalizeCoverSize("huge"), "medium");

  const previousDocument = globalThis.document;
  let lightBody = false;
  const classes = new Set(["bestiary-app"]);
  const element = {
    dataset: {},
    classList: {
      contains: (name) => classes.has(name),
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
    },
  };
  globalThis.document = { body: { classList: { contains: (name) => name === "theme-light" && lightBody } } };
  try {
    stampTheme(element);
    assert.equal(element.dataset.theme, "night");
    assert.equal(element.dataset.accent, "brass");
    assert.equal(element.dataset.density, "comfortable");
    assert.equal(element.dataset.coverSize, "medium");

    lightBody = true;
    stampTheme(element);
    assert.equal(element.dataset.theme, "parchment");

    classes.add("theme-dark");
    stampTheme(element);
    assert.equal(element.dataset.theme, "night");
  } finally {
    globalThis.document = previousDocument;
  }
});

test("stampTheme applies aim-theme-fade only on live Foundry scheme transitions when motion is enabled", () => {
  const previousDocument = globalThis.document;
  const previousMatchMedia = globalThis.matchMedia;
  let lightBody = false;
  let reducedMotion = false;
  const classes = new Set(["bestiary-app"]);
  const element = {
    dataset: {},
    classList: {
      contains: (name) => classes.has(name),
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
    },
  };
  globalThis.document = { body: { classList: { contains: (name) => name === "theme-light" && lightBody } } };
  globalThis.matchMedia = () => ({ matches: reducedMotion });
  try {
    stampTheme(element);
    assert.equal(classes.has("aim-theme-fade"), false);

    lightBody = true;
    stampTheme(element);
    assert.equal(classes.has("aim-theme-fade"), true);

    classes.delete("aim-theme-fade");
    reducedMotion = true;
    lightBody = false;
    stampTheme(element);
    assert.equal(classes.has("aim-theme-fade"), false);
  } finally {
    globalThis.document = previousDocument;
    globalThis.matchMedia = previousMatchMedia;
  }
});
