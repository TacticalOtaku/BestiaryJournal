import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry = {
  applications: {
    api: {
      ApplicationV2: class {
        constructor(options = {}) {
          this.options = options;
        }
        async close() {
          this.closed = true;
        }
        render() {}
      },
    },
  },
  utils: { randomID: () => "tile", mergeObject: (base, extra) => ({ ...base, ...extra }) },
};
globalThis.Hooks = { on() {}, callAll() {} };
globalThis.document = { addEventListener() {} };

const { BestiaryTileEditor } = await import("../../scripts/ui/editors/tile-editor.js");

function setupWorld() {
  const settings = {
    bestiaryData: {
      revision: 0,
      sections: [{ id: "s1", name: "Forest", sort: 100, families: [], creatures: [] }],
    },
    bestiaryKnowledge: { revision: 0, users: {} },
    bestiarySocial: { revision: 0, comments: [] },
    researchTiers: [],
    tierBlockConfig: {},
  };
  const warnings = [];
  globalThis.ui = { notifications: { warn: (msg) => warnings.push(msg), error() {} } };
  globalThis.game = {
    user: { id: "gm", isGM: true, active: true },
    users: { contents: [{ id: "gm", isGM: true, active: true }], get: () => null },
    i18n: { localize: (key) => key, has: () => false },
    socket: { emit() {} },
    settings: {
      get: (_scope, key) => structuredClone(settings[key]),
      set: async (_scope, key, value) => {
        settings[key] = structuredClone(value);
      },
    },
  };
  return { settings, warnings };
}

test("BestiaryTileEditor prepares section and family contexts for Svelte", async () => {
  const sectionEditor = new BestiaryTileEditor({ mode: "section" });
  const sectionCtx = await sectionEditor._prepareContext();
  assert.equal(sectionCtx.isFamily, false);
  assert.equal(sectionCtx.isEdit, false);
  assert.equal(sectionCtx.nameLabel, "BESTIARY.SectionName");

  const familyEditor = new BestiaryTileEditor({
    mode: "family",
    sectionId: "s1",
    tileData: { id: "f1", name: "Wolves", image: "wolves.webp", hidden: true },
  });
  const familyCtx = await familyEditor._prepareContext();
  assert.equal(familyCtx.isFamily, true);
  assert.equal(familyCtx.isEdit, true);
  assert.equal(familyCtx.name, "Wolves");
  assert.equal(familyCtx.image, "wolves.webp");
  assert.equal(familyCtx.hidden, true);
  assert.equal(familyCtx.nameLabel, "BESTIARY.Families.Name");
});

test("BestiaryTileEditor validates names and dispatches section create/update commands", async () => {
  const { settings, warnings } = setupWorld();
  const creator = new BestiaryTileEditor({ mode: "section" });
  assert.equal(await creator.saveTile({ name: "   " }), false);
  assert.equal(warnings.length, 1);
  assert.equal(settings.bestiaryData.sections.length, 1);

  assert.equal(await creator.saveTile({ name: "Swamp", image: "swamp.webp", hidden: true }), true);
  assert.equal(creator.closed, true);
  assert.equal(settings.bestiaryData.sections.length, 2);
  assert.equal(settings.bestiaryData.sections[1].name, "Swamp");
  assert.equal(settings.bestiaryData.sections[1].image, "swamp.webp");
  assert.equal(settings.bestiaryData.sections[1].hidden, true);

  const editor = new BestiaryTileEditor({
    mode: "section",
    tileData: { id: "s1", name: "Forest", image: "", hidden: false },
  });
  assert.equal(await editor.saveTile({ name: "Deep Woods", image: "woods.webp" }), true);
  assert.equal(settings.bestiaryData.sections[0].name, "Deep Woods");
  assert.equal(settings.bestiaryData.sections[0].image, "woods.webp");
});
