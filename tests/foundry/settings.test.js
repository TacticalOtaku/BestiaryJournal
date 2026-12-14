import test from "node:test";
import assert from "node:assert/strict";

const keybindings = new Map();
const settingsValues = new Map([["bestiary-journal.debug", false]]);

globalThis.CONST = { KEYBINDING_PRECEDENCE: { NORMAL: 1 } };
globalThis.game = {
  settings: {
    settings: new Map(),
    register: (scope, key, config) => {
      settingsValues.set(`${scope}.${key}`, config.default);
    },
    get: (scope, key) => settingsValues.get(`${scope}.${key}`),
  },
  keybindings: {
    register: (scope, key, config) => keybindings.set(`${scope}.${key}`, config),
  },
};

const { formatKeybinding, registerBestiarySettings } = await import("../../scripts/foundry/settings.js");

test("registerBestiarySettings binds openBestiary to B by default", () => {
  registerBestiarySettings();
  const binding = keybindings.get("bestiary-journal.openBestiary");
  assert.ok(binding);
  assert.deepEqual(binding.editable, [{ key: "KeyB" }]);
  assert.equal(formatKeybinding(binding.editable), "B");
});
