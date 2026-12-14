import test from "node:test";
import assert from "node:assert/strict";

import {
  canUserViewBestiaryCreature,
  handleBestiaryStoreSocket,
  resolveBestiaryCreatureUuid,
} from "../../scripts/foundry/bestiary-store.js";

const UUID = "Actor.goblin";

/** Just enough Foundry for the authoritative GM to relay a player's command. */
function setupWorld({ includeCustomSkills = false, researchSkills = null, customSkills = {} } = {}) {
  const values = {
    bestiaryData: {
      sections: [
        {
          id: "s1",
          name: "Caves",
          creatures: [{ uuid: UUID, ...(researchSkills ? { research: { skills: researchSkills } } : {}) }],
        },
      ],
    },
    bestiaryKnowledge: {},
    bestiarySocial: {},
    tierBlockConfig: {},
    researchRollEnabled: true,
    researchSingleAttempt: false,
    includeCustomSkills,
  };
  const flags = {};
  const user = (id, isGM) => ({
    id,
    isGM,
    active: true,
    getFlag: (scope, key) => flags[`${id}.${key}`],
    unsetFlag: async (scope, key) => delete flags[`${id}.${key}`],
  });
  const gm = user("gm", true);
  const player = user("p1", false);
  const users = [gm, player];
  const emitted = [];
  const messages = new Map();
  let counter = 0;

  globalThis.game = {
    user: gm,
    users: {
      contents: users,
      get: (id) => users.find((item) => item.id === id),
      filter: (fn) => users.filter(fn),
    },
    settings: {
      get: (scope, key) => structuredClone(values[key]),
      set: async (scope, key, value) => {
        values[key] = structuredClone(value);
      },
    },
    socket: { emit: (name, message) => emitted.push(message) },
    messages: { get: (id) => messages.get(id) },
    actors: {
      get: (id) =>
        id === "hero" ? { name: "Hero", testUserPermission: (owner) => owner.id === "p1" } : null,
    },
    i18n: { localize: (key) => key, format: (key) => key, has: () => false },
  };
  globalThis.foundry = { utils: { randomID: () => `id${++counter}` } };
  globalThis.Hooks = { callAll() {} };
  globalThis.CONFIG = { DND5E: { skills: customSkills } };
  globalThis.fromUuid = async () => ({
    name: "Goblin",
    system: { details: { cr: 0.25, type: { value: "humanoid" } } },
  });
  globalThis.ChatMessage = { create: async () => ({}) };
  globalThis.document = {
    createElement: () => ({ className: "", textContent: "", append() {}, outerHTML: "<div></div>" }),
  };

  /** What a player's client does: persist the request on its own user, then name it over the socket. */
  async function send(requestId, command, { requesterId = "p1" } = {}) {
    flags[`${requesterId}.commandRequest`] = JSON.stringify({ requestId, command, issuedAt: Date.now() });
    await handleBestiaryStoreSocket({ action: "bestiaryCommand", requestId, requesterId });
    return emitted.at(-1);
  }

  function addRoll(id, { consumed = false, total = 18, skillId = "his" } = {}) {
    const message = {
      id,
      type: "check",
      system: { ability: "int", skill: skillId, tool: null },
      flags: { research: { uuid: UUID, consumed } },
      getFlag: (scope, key) => (scope === "dnd5e" ? undefined : message.flags[key]),
      setFlag: async (scope, key, value) => {
        message.flags[key] = value;
      },
      rolls: [{ total }],
      author: { id: "p1" },
      speaker: { actor: "hero" },
      timestamp: Date.now(),
      whisper: [],
      blind: false,
    };
    messages.set(id, message);
    return message;
  }

  return { values, flags, send, addRoll, emitted };
}

const comment = { type: "addComment", uuid: UUID, text: "Smells of smoke", channel: "party" };

test("a replayed request runs its command once", async () => {
  const world = setupWorld();
  assert.equal((await world.send("r-replay", comment)).error, null);
  assert.equal(world.flags["p1.commandRequest"], undefined, "the GM clears the handled request");
  await world.send("r-replay", comment);
  assert.equal(world.values.bestiarySocial.comments.length, 1);
});

test("a socket message naming a request the player never persisted is rejected", async () => {
  const world = setupWorld();
  world.flags["p1.commandRequest"] = JSON.stringify({ requestId: "r-real", command: comment });
  await handleBestiaryStoreSocket({ action: "bestiaryCommand", requestId: "r-forged", requesterId: "p1" });
  assert.equal(world.values.bestiarySocial.comments, undefined);
});

test("a player cannot run a GM command through the relay", async () => {
  const world = setupWorld();
  const result = await world.send("r-gm", { type: "setKnowledge", uuid: UUID, userIds: ["p1"], tier: 3 });
  assert.equal(result.error, "BESTIARY.Errors.GmOnly");
  assert.deepEqual(world.values.bestiaryKnowledge, {});
});

test("a research roll is judged by the GM and counts once", async () => {
  const world = setupWorld();
  const roll = world.addRoll("m1");
  const research = { type: "recordResearch", uuid: UUID, sectionId: "s1", messageId: "m1" };

  assert.equal((await world.send("r-roll", research)).error, null);
  assert.equal(world.values.bestiaryKnowledge.users.p1[UUID].tier, 1);
  assert.equal(roll.flags.research.consumed, true);

  const replay = await world.send("r-roll-again", research);
  assert.equal(replay.error, "BESTIARY.Errors.ResearchUnverified");
  assert.equal(world.values.bestiaryKnowledge.users.p1[UUID].tier, 1);
});

test("overlapping requests with different IDs cannot spend the same research roll twice", async () => {
  const world = setupWorld();
  const roll = world.addRoll("m-overlap");
  const research = { type: "recordResearch", uuid: UUID, messageId: "m-overlap" };

  await Promise.all([world.send("r-overlap-first", research), world.send("r-overlap-second", research)]);

  const record = world.values.bestiaryKnowledge.users.p1[UUID];
  assert.equal(record.tier, 1, "one successful roll earns exactly one tier");
  assert.equal(record.attempts, 1, "one roll counts as exactly one attempt");
  assert.equal(roll.flags.research.consumed, true);
  const responses = world.emitted.filter((message) => message.action === "bestiaryCommandResult");
  assert.deepEqual(
    responses.map((message) => message.error),
    [null, "BESTIARY.Errors.ResearchUnverified"],
  );
  assert.equal(
    (await world.send("r-after-overlap", comment)).error,
    null,
    "the queue still accepts later commands",
  );
});

test("a roll made by someone else's character is rejected", async () => {
  const world = setupWorld();
  world.addRoll("m2").speaker.actor = "villain";
  const result = await world.send("r-foreign", { type: "recordResearch", uuid: UUID, messageId: "m2" });
  assert.equal(result.error, "BESTIARY.Errors.ResearchUnverified");
  assert.deepEqual(world.values.bestiaryKnowledge, {});
});

test("the reducer's refusal reaches the player in their own words", async () => {
  const world = setupWorld();
  const result = await world.send("r-gm-channel", { ...comment, channel: "gm" });
  assert.equal(result.error, "BESTIARY.Errors.GmChannel");
  assert.equal(world.values.bestiarySocial.comments, undefined);
});

test("a custom skill research roll is judged according to the includeCustomSkills world setting", async () => {
  const customSkills = { mec: { label: "Механика" } };
  const research = { type: "recordResearch", uuid: UUID, sectionId: "s1", messageId: "m-custom" };

  const disabled = setupWorld({ includeCustomSkills: false, researchSkills: ["mec"], customSkills });
  const disabledRoll = disabled.addRoll("m-custom", { skillId: "mec" });
  const rejected = await disabled.send("r-custom-off", research);
  assert.ok(rejected.error);
  assert.equal(disabledRoll.flags.research.consumed, false);
  assert.equal(disabled.values.bestiaryKnowledge.users, undefined);

  // With custom skills disabled, the automatic skill remains accepted as fallback.
  disabled.addRoll("m-auto", { skillId: "his" });
  assert.equal((await disabled.send("r-auto-fallback", { ...research, messageId: "m-auto" })).error, null);
  assert.equal(disabled.values.bestiaryKnowledge.users.p1[UUID].tier, 1);

  const enabled = setupWorld({ includeCustomSkills: true, researchSkills: ["mec"], customSkills });
  const enabledRoll = enabled.addRoll("m-custom", { skillId: "mec" });
  assert.equal((await enabled.send("r-custom-on", research)).error, null);
  assert.equal(enabled.values.bestiaryKnowledge.users.p1[UUID].tier, 1);
  assert.equal(enabledRoll.flags.research.consumed, true);
});

test("canUserViewBestiaryCreature and resolveBestiaryCreatureUuid resolve actors of bestiary creatures", () => {
  setupWorld();
  const data = {
    sections: [
      {
        id: "s1",
        name: "Crypt",
        hidden: false,
        sort: 0,
        families: [],
        creatures: [{ uuid: "Compendium.dnd5e.monsters.Actor.drowned", hidden: false }],
      },
    ],
  };
  const worldDrowned = {
    uuid: "Actor.drownedWorld",
    _stats: { compendiumSource: "Compendium.dnd5e.monsters.Actor.drowned" },
  };
  globalThis.game.actors = {
    get: (id) => (id === "drownedWorld" ? worldDrowned : null),
  };

  const player = { id: "p1", isGM: false };
  assert.equal(
    resolveBestiaryCreatureUuid("Scene.1.Token.9.Actor.drownedWorld", data),
    "Compendium.dnd5e.monsters.Actor.drowned",
  );
  assert.equal(canUserViewBestiaryCreature("Actor.drownedWorld", player, data), true);
  assert.equal(canUserViewBestiaryCreature("Scene.1.Token.9.Actor.drownedWorld", player, data), true);
  assert.equal(canUserViewBestiaryCreature("Actor.unrelated", player, data), false);
});
