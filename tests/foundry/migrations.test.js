import test from "node:test";
import assert from "node:assert/strict";

import { runMigrations } from "../../scripts/foundry/migrations.js";
import { NEVER_TIER } from "../../scripts/core/research-model.js";

function setupWorld() {
  const values = {
    tierSchemaVersion: 0,
    tierBlockConfig: { biography: 4, actions: 2 },
    bestiaryData: {
      sections: [
        {
          id: "s1",
          name: "Woods",
          creatures: [
            {
              uuid: "Actor.wolf",
              blockTiers: { alignment: 4, hp: 2 },
              itemTiers: { "actions:bite": 4 },
            },
          ],
        },
      ],
    },
    bestiarySocial: { revision: 0, comments: [] },
  };
  globalThis.game = {
    journal: null,
    settings: {
      get: (scope, key) => structuredClone(values[key]),
      set: async (scope, key, value) => {
        values[key] = structuredClone(value);
      },
    },
  };
  return values;
}

test("migrateLegacyNeverTier upgrades legacy GM-only value 4 to NEVER_TIER once without affecting later custom tier 4", async (t) => {
  t.mock.method(console, "info", () => {});
  const values = setupWorld();

  assert.equal(await runMigrations(), true);
  assert.equal(values.tierSchemaVersion, 1);
  assert.deepEqual(values.tierBlockConfig, { biography: NEVER_TIER, actions: 2 });
  assert.deepEqual(values.bestiaryData.sections[0].creatures[0].blockTiers, {
    alignment: NEVER_TIER,
    hp: 2,
  });
  assert.deepEqual(values.bestiaryData.sections[0].creatures[0].itemTiers, { "actions:bite": NEVER_TIER });

  // Once migrated, a custom tier 4 is left untouched on subsequent runs.
  values.tierBlockConfig.actions = 4;
  assert.equal(await runMigrations(), false);
  assert.equal(values.tierBlockConfig.actions, 4);
});

test("migrateLegacyNeverTier handles missing/failed writes gracefully", async (t) => {
  t.mock.method(console, "error", () => {});
  const values = setupWorld();
  const before = structuredClone(values);
  globalThis.game.settings.set = async () => {
    throw new Error("disk full");
  };
  assert.equal(await runMigrations(), false);
  assert.deepEqual(values, before);
});
