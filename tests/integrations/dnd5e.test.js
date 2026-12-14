import test from "node:test";
import assert from "node:assert/strict";

import {
  enrichText,
  extractCreatureData,
  extractCreatureSummary,
  extractItemActivities,
  getDnd5eSkillIds,
  localizeConfigLabel,
  readResearchRoll,
  skillLabel,
} from "../../scripts/integrations/dnd5e.js";

globalThis.game = { i18n: { localize: (key) => key, has: () => false } };
globalThis.CONFIG = { DND5E: { abilities: { dex: { abbreviation: "DEX" }, con: { abbreviation: "CON" } } } };

test("activities read dnd5e 6.1.2 shapes: prepared labels, activation.value, TargetField, and Set of save abilities", () => {
  const previousActivityTypes = globalThis.CONFIG.DND5E.activityTypes;
  const previousAreaTargets = globalThis.CONFIG.DND5E.areaTargetTypes;
  globalThis.CONFIG.DND5E.activityTypes = {
    teleport: { documentClass: { metadata: { title: "Teleport" } } },
  };
  globalThis.CONFIG.DND5E.areaTargetTypes = { cone: { label: "Cone" } };
  try {
    const item = {
      id: "breath",
      system: {
        activities: new Map([
          [
            "a1",
            {
              id: "a1",
              name: "Bite",
              type: "attack",
              activation: { type: "action", value: 1 },
              attack: { bonus: "" },
              damage: { parts: [{ formula: "1d6 + @mod", types: new Set(["piercing"]) }] },
              labels: { toHit: "+4", damage: [{ label: "1d6 + 2 Piercing" }], range: "5 ft" },
            },
          ],
          [
            "a2",
            {
              id: "a2",
              name: "Breath",
              type: "save",
              activation: { type: "legendary", value: 2 },
              save: { ability: new Set(["dex", "con"]), dc: { value: 13 } },
              target: { template: { size: 30, units: "ft", type: "cone" }, affects: { count: "", type: "" } },
              labels: {},
            },
          ],
          [
            "a3",
            {
              id: "a3",
              name: "Step",
              type: "teleport",
              activation: { type: "bonus", value: 1 },
              labels: { target: "Self" },
            },
          ],
        ]),
      },
    };
    const [bite, breath, step] = extractItemActivities(item);
    assert.equal(bite.typeLabel, "BESTIARY.ActivityAttack");
    assert.equal(bite.attack, "+4");
    assert.equal(bite.damage, "1d6 + 2 Piercing");
    assert.equal(bite.range, "5 ft");
    assert.equal(breath.activationLabel, "2 BESTIARY.ActivityLegendary");
    assert.equal(breath.save, "DEX/CON DC 13");
    assert.equal(breath.target, "30 BESTIARY.UnitFeet Cone");
    assert.equal(step.typeLabel, "Teleport");
    assert.equal(step.target, "Self");
  } finally {
    globalThis.CONFIG.DND5E.activityTypes = previousActivityTypes;
    globalThis.CONFIG.DND5E.areaTargetTypes = previousAreaTargets;
  }
});

test("extractCreatureData reads dnd5e 6.1.2 movement.speeds, Set properties, rarities, weight, and uses", async () => {
  const prevProps = globalThis.CONFIG.DND5E.itemProperties;
  const prevRarities = globalThis.CONFIG.DND5E.itemRarity;
  globalThis.CONFIG.DND5E.itemProperties = { fin: { label: "Finesse" }, lgt: { label: "Light" } };
  globalThis.CONFIG.DND5E.itemRarity = { rare: "Rare" };
  try {
    const actor = {
      id: "dragon",
      uuid: "Actor.dragon",
      name: "Young Dragon",
      img: "dragon.webp",
      prototypeToken: { texture: { src: "dragon-tok.webp" } },
      system: {
        attributes: {
          movement: {
            speeds: { walk: "40", fly: 80, jump: 15 },
            units: "ft",
            hover: true,
            ignoredDifficultTerrain: new Set(["all"]),
          },
          senses: { ranges: { darkvision: 120 }, units: "ft" },
          hp: { value: 100, max: 100 },
          ac: { value: 18 },
        },
        traits: { size: "lg" },
        details: { cr: 10, type: { value: "dragon" } },
      },
      items: [
        {
          id: "w1",
          uuid: "Item.w1",
          name: "Shortsword",
          type: "weapon",
          system: {
            type: { value: "martialM" },
            properties: new Set(["fin", "lgt"]),
            quantity: 1,
            weight: { value: 2, units: "lb" },
            activities: new Map(),
          },
          labels: {},
        },
        {
          id: "e1",
          uuid: "Item.e1",
          name: "Amulet",
          type: "equipment",
          system: {
            type: { value: "trinket" },
            equipped: true,
            attuned: true,
            rarities: new Set(["rare"]),
            properties: new Set(),
            quantity: 1,
            weight: { value: 0, units: "lb" },
            uses: { spent: 1, max: 3, value: 2 },
            activities: new Map(),
          },
          labels: {},
        },
      ],
    };

    const creature = await extractCreatureData(actor);
    assert.deepEqual(creature.speeds, { walk: 40, fly: 80 });
    assert.ok(creature.movementTraits.includes("BESTIARY.HoverMovement"));
    assert.ok(creature.movementTraits.includes("BESTIARY.IgnoresDifficultTerrain"));

    const sword = creature.inventory.find((entry) => entry.id === "w1");
    assert.deepEqual(
      sword.tags.find((tag) => tag.label === "BESTIARY.ItemProperties"),
      { label: "BESTIARY.ItemProperties", value: "Finesse, Light", isAccent: true },
    );
    assert.deepEqual(
      sword.stats.find((stat) => stat.label === "BESTIARY.ItemWeight"),
      { label: "BESTIARY.ItemWeight", value: "2 BESTIARY.UnitPounds" },
    );

    const amulet = creature.inventory.find((entry) => entry.id === "e1");
    assert.deepEqual(
      amulet.stats.find((stat) => stat.label === "BESTIARY.ItemUses"),
      { label: "BESTIARY.ItemUses", value: "2/3" },
    );
    assert.equal(
      amulet.stats.find((stat) => stat.label === "BESTIARY.ItemWeight"),
      undefined,
    );
    const eqProps = amulet.tags.find((tag) => tag.label === "BESTIARY.ItemProperties")?.value ?? "";
    assert.match(eqProps, /Rare/);
  } finally {
    globalThis.CONFIG.DND5E.itemProperties = prevProps;
    globalThis.CONFIG.DND5E.itemRarity = prevRarities;
  }
});

test("a failed enrichment shows nothing instead of the raw text with its GM secrets", async () => {
  const enrichHTML = async () => {
    throw new Error("broken embed");
  };
  globalThis.foundry = { applications: { ux: { TextEditor: { implementation: { enrichHTML } } } } };
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(await enrichText('<p>Old.</p><section class="secret">A lich in disguise</section>'), "");
  } finally {
    console.warn = warn;
  }
});

test("languages are named from dnd5e's nested catalogue, not shown as keys", () => {
  const languages = {
    standard: { label: "Standard", children: { common: "Common", goblin: { label: "Goblin" } } },
    druidic: "Druidic",
  };
  assert.equal(localizeConfigLabel(languages, "common", "common"), "Common");
  assert.equal(localizeConfigLabel(languages, "goblin", "goblin"), "Goblin");
  assert.equal(localizeConfigLabel(languages, "druidic"), "Druidic");
  assert.equal(
    localizeConfigLabel(languages, "abyssal", "abyssal"),
    "abyssal",
    "an unknown key keeps its fallback",
  );
});

test("a research roll is read from the dnd5e 6.1.2 check message", () => {
  const message = {
    type: "check",
    author: { id: "p1" },
    speaker: { actor: "hero" },
    system: { ability: "int", skill: "arc", tool: null },
    rolls: [{ total: 17 }],
    timestamp: 42,
  };
  assert.deepEqual(readResearchRoll(message), {
    authorId: "p1",
    actorId: "hero",
    isSkillCheck: true,
    skill: "arc",
    total: 17,
    at: 42,
  });
  assert.equal(readResearchRoll(null), null);
  assert.equal(
    readResearchRoll({ ...message, system: { ability: "int", skill: null, tool: "thief" } }).isSkillCheck,
    false,
  );
  assert.equal(readResearchRoll({ ...message, type: "attack" }).isSkillCheck, false);
});

test("getDnd5eSkillIds and skillLabel read custom skills from CONFIG.DND5E.skills", () => {
  const previous = globalThis.CONFIG.DND5E.skills;
  try {
    globalThis.CONFIG.DND5E.skills = {
      nat: { label: "Nature" },
      mec: { label: "Механика", ability: "int" },
      sci: { name: "Наука", ability: "int" },
      disabled: null,
    };
    assert.deepEqual(getDnd5eSkillIds(), ["nat", "mec", "sci"]);
    assert.equal(skillLabel("mec"), "Механика");
    assert.equal(skillLabel("sci"), "Наука");

    globalThis.CONFIG.DND5E.skills = new Map([
      ["mec", { label: "Механика" }],
      ["off", false],
    ]);
    assert.deepEqual(getDnd5eSkillIds(), ["mec"]);
  } finally {
    globalThis.CONFIG.DND5E.skills = previous;
  }
});

test("extractCreatureSummary reads identity, vitals, and speeds without roll data or items", () => {
  let touchedItems = false;
  let calledRollData = false;
  const actor = {
    id: "wolf",
    uuid: "Actor.wolf",
    name: "Dire Wolf",
    img: "wolf.webp",
    prototypeToken: { texture: { src: "wolf-tok.webp" } },
    system: {
      attributes: {
        movement: { speeds: { walk: 50 }, units: "ft" },
        hp: { value: 37, max: 37, formula: "5d10 + 10" },
        ac: { value: 14, label: "Natural Armor" },
      },
      traits: { size: "lg" },
      details: { cr: 1, type: { value: "beast" } },
    },
    get items() {
      touchedItems = true;
      return [];
    },
    getRollData() {
      calledRollData = true;
      return {};
    },
  };

  const summary = extractCreatureSummary(actor);
  assert.equal(touchedItems, false);
  assert.equal(calledRollData, false);
  assert.equal(summary.name, "Dire Wolf");
  assert.equal(summary.cr, 1);
  assert.equal(summary.ac.value, 14);
  assert.equal(summary.hp.max, 37);
  assert.deepEqual(summary.speeds, { walk: 50 });
});
