import test from "node:test";
import assert from "node:assert/strict";

const handlers = {};
const refreshes = [];
let settingsReads = 0;
let rollDataCalls = 0;
globalThis.Hooks = {
  on: (name, fn) => (handlers[name] = fn),
  callAll: (name, payload) => refreshes.push({ name, payload }),
};
globalThis.CONFIG = { DND5E: {} };
const actors = new Map([
  [
    "Actor.wolf",
    {
      id: "wolf",
      uuid: "Actor.wolf",
      name: "Dire Wolf",
      type: "npc",
      img: "wolf.webp",
      system: { details: { cr: 1 }, attributes: { ac: { value: 14 }, hp: { value: 37, max: 37 } } },
      items: [],
      getRollData() {
        rollDataCalls += 1;
        return {};
      },
    },
  ],
]);
globalThis.fromUuid = async (uuid) => actors.get(uuid) ?? null;
globalThis.game = {
  i18n: { localize: (key) => key, has: () => false },
  settings: {
    get: (scope, key) => {
      settingsReads += 1;
      return key === "bestiaryData" ? { sections: [{ id: "s1", creatures: [{ uuid: "Actor.wolf" }] }] } : {};
    },
  },
};
// The cache binds its Foundry hooks on import, so the stand-ins have to exist first.
const { getCreatureData, getCreatureSummaries } =
  await import("../../scripts/foundry/world/creature-cache.js");

test("editing a bestiary actor, or anything inside it, redraws the windows showing it", () => {
  handlers.updateActor({ documentName: "Actor", uuid: "Actor.wolf" });
  handlers.updateItem({ documentName: "Item", parent: { documentName: "Actor", uuid: "Actor.wolf" } });
  handlers.updateActor({ documentName: "Actor", uuid: "Actor.stranger" });

  const refresh = {
    name: "bestiaryJournalRefresh",
    payload: { changed: { creatures: true }, uuids: ["Actor.wolf"] },
  };
  assert.deepEqual(refreshes, [refresh, refresh], "an actor outside the bestiary redraws nothing");
});

test("editing a non-NPC actor skips cache invalidation before reading bestiary settings", () => {
  const readsBefore = settingsReads;
  const refreshesBefore = refreshes.length;
  handlers.updateActor({ documentName: "Actor", uuid: "Actor.hero", type: "character" });
  handlers.updateItem({
    documentName: "Item",
    parent: { documentName: "Actor", uuid: "Actor.hero", type: "character" },
  });
  assert.equal(settingsReads, readsBefore);
  assert.equal(refreshes.length, refreshesBefore);
});

test("getCreatureSummaries avoids full extraction and reuses cached full data", async () => {
  rollDataCalls = 0;
  const summaries = await getCreatureSummaries(["Actor.wolf"]);
  assert.equal(summaries.get("Actor.wolf")?.name, "Dire Wolf");
  assert.equal(rollDataCalls, 0);

  const full = await getCreatureData("Actor.wolf");
  assert.equal(full?.name, "Dire Wolf");
  assert.equal(rollDataCalls, 1);

  const reused = await getCreatureSummaries(["Actor.wolf"]);
  assert.equal(reused.get("Actor.wolf")?.features?.length, 0);
  assert.equal(rollDataCalls, 1);

  handlers.updateActor(actors.get("Actor.wolf"));
  await getCreatureSummaries(["Actor.wolf"]);
  assert.equal(rollDataCalls, 1, "invalidated summary re-extracts without running getRollData");
});
