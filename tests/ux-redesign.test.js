import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

globalThis.foundry = {
  applications: {
    instances: new Map(),
    api: {
      ApplicationV2: class {
        constructor(options = {}) {
          this.options = options;
          this.closeCount = 0;
        }
        async render() {
          return this;
        }
        async close() {
          this.closeCount += 1;
          return this;
        }
        bringToFront() {}
      },
      HandlebarsApplicationMixin: (Base) => Base,
    },
  },
  utils: {
    randomID: (() => {
      let id = 0;
      return () => `ux${++id}`;
    })(),
    escapeHTML: (value) => String(value),
    mergeObject: (base, extra) => ({ ...base, ...extra }),
  },
};
globalThis.Hooks = { on() {}, callAll() {} };
globalThis.document = { addEventListener() {} };
globalThis.CONFIG = {
  DND5E: {
    creatureTypes: { beast: { label: "Beast" }, undead: { label: "Undead" } },
    actorSizes: { med: { label: "Medium" } },
  },
};
globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } };

const actors = new Map([
  [
    "Actor.wolf",
    { uuid: "Actor.wolf", name: "Dire Wolf", type: "npc", img: "wolf.webp", system: {}, items: [] },
  ],
  [
    "Actor.goblin",
    { uuid: "Actor.goblin", name: "Goblin Scout", type: "npc", img: "goblin.webp", system: {}, items: [] },
  ],
  [
    "Actor.lich",
    { uuid: "Actor.lich", name: "Archlich", type: "npc", img: "lich.webp", system: {}, items: [] },
  ],
]);
globalThis.fromUuid = async (uuid) => actors.get(uuid) ?? null;

function setupGame({ players = [] } = {}) {
  const values = {
    bestiaryData: {
      sections: [
        {
          id: "forest",
          name: "Whispering Woods",
          families: [{ id: "beasts", name: "Forest Beasts", image: "beasts.webp" }],
          creatures: [
            { uuid: "Actor.wolf", familyId: "beasts" },
            { uuid: "Actor.goblin", familyId: null },
          ],
        },
        {
          id: "crypt",
          name: "Sunken Crypt",
          families: [],
          creatures: [{ uuid: "Actor.lich", locked: true }],
        },
      ],
    },
    bestiaryKnowledge: {
      users: {
        p1: { "Actor.wolf": { tier: 2 }, "Actor.goblin": { tier: 1 }, "Actor.lich": { tier: 3 } },
        p2: { "Actor.wolf": { tier: 2 }, "Actor.goblin": { tier: 0 }, "Actor.lich": { tier: 3 } },
      },
    },
    bestiarySocial: {},
    tierBlockConfig: {},
    favoriteCreatures: [],
  };
  const gm = { id: "gm", name: "GM", isGM: true, active: true };
  const users = [gm, ...players];
  globalThis.game = {
    user: gm,
    users: { contents: users, get: (id) => users.find((u) => u.id === id) ?? null },
    modules: { get: () => null },
    settings: {
      get: (_scope, key) => structuredClone(values[key]),
      set: async (_scope, key, value) => {
        values[key] = structuredClone(value);
      },
    },
    i18n: {
      lang: "en",
      localize: (key) => key,
      has: () => false,
      format: (key, data = {}) => `${key}:${JSON.stringify(data)}`,
    },
  };
  return values;
}

setupGame({
  players: [
    { id: "p1", name: "Alice", isGM: false },
    { id: "p2", name: "Bob", isGM: false },
  ],
});

const { BestiaryKnowledgeBoard } = await import("../scripts/ui/knowledge-board.js");
const { BestiaryApp } = await import("../scripts/ui/bestiary-app.js");
const { BestiaryCreatureView } = await import("../scripts/ui/creature-view.js");
const { createApi } = await import("../scripts/ui/api.js");
const { CollectionWorkspaceController } = await import("../scripts/ui/collection-workspace.js");
const { buildFamilyGroups } = await import("../scripts/ui/section-model.js");
const { SILHOUETTE_PLACEHOLDER } = await import("../scripts/core/image-framing.js");

test("KnowledgeBoard computes whole-party status, scopes families, and batch-applies rows", async () => {
  const values = setupGame({
    players: [
      { id: "p1", name: "Alice", isGM: false },
      { id: "p2", name: "Bob", isGM: false },
    ],
  });
  const board = new BestiaryKnowledgeBoard({ sectionId: "forest" });

  const context = await board._prepareContext();
  assert.equal(context.rows.length, 2);

  const wolf = context.rows.find((row) => row.uuid === "Actor.wolf");
  const goblin = context.rows.find((row) => row.uuid === "Actor.goblin");
  assert.equal(wolf.partyIsMixed, false);
  assert.equal(wolf.partyKey, "studied");
  assert.equal(goblin.partyIsMixed, true);
  assert.equal(goblin.partyOptions[0].selected, true);
  assert.equal(context.hasFamilies, true);

  board.setFamily("beasts");
  const beastsContext = await board._prepareContext();
  assert.deepEqual(
    beastsContext.rows.map((row) => row.uuid),
    ["Actor.wolf"],
  );

  const applied = await board.applyBulk({ uuids: ["Actor.wolf"], tier: 3, userId: "", confirm: false });
  assert.equal(applied, true);
  assert.equal(values.bestiaryKnowledge.users.p1["Actor.wolf"].tier, 3);
  assert.equal(values.bestiaryKnowledge.users.p2["Actor.wolf"].tier, 3);
  assert.equal(values.bestiaryKnowledge.users.p1["Actor.goblin"].tier, 1);

  const cryptBoard = new BestiaryKnowledgeBoard({ sectionId: "crypt" });
  const cryptContext = await cryptBoard._prepareContext();
  assert.equal(cryptContext.rows.length, 1);
  assert.equal(cryptContext.rows[0].locked, true);
});

test("buildFamilyGroups attaches progress summaries and distinguishes system vs custom families", () => {
  setupGame();
  const groups = buildFamilyGroups(
    { id: "forest" },
    [{ id: "beasts", name: "Forest Beasts", image: "beasts.webp" }],
    [
      { uuid: "Actor.wolf", familyId: "beasts", progressTier: 2, isMissing: false },
      { uuid: "Actor.goblin", familyId: "__ungrouped__", progressTier: 0, isMissing: false },
    ],
    true,
  );
  assert.equal(groups.length, 2);
  assert.equal(groups[0].isSystemGroup, false);
  assert.equal(groups[0].progress.known, 1);
  assert.equal(groups[0].progress.total, 1);
  assert.equal(groups[1].isSystemGroup, true);
  assert.equal(groups[1].progress.known, 0);
  assert.equal(groups[1].progress.total, 1);
});

test("BestiaryApp switches to collection workspace in-place without closing and recovers gracefully when removed", async () => {
  setupGame();
  const app = new BestiaryApp();
  await app.openCollection("forest");

  assert.equal(app.closeCount, 0);
  assert.equal(app._activeView, "collection");
  assert.equal(app._activeSectionId, "forest");

  const colContext = await app._prepareContext();
  assert.equal(colContext.isCollection, true);
  assert.equal(colContext.collection.sectionName, "Whispering Woods");
  assert.equal(colContext.collection.groups.length, 2);
  assert.equal(colContext.sections.find((section) => section.id === "forest").isActive, true);

  await app.returnToHome();
  assert.equal(app._activeView, "overview");
  assert.equal(app._activeSectionId, null);

  await app.openCollection("nonexistent");
  const fallbackContext = await app._prepareContext();
  assert.equal(fallbackContext.isCollection, false);
  assert.equal(fallbackContext.sections.length, 2);
});

test("UX redesign invariants hold across Svelte views, remaining templates, the core placeholder, and CSS rules", () => {
  assert.equal(SILHOUETTE_PLACEHOLDER, "icons/svg/mystery-man.svg");

  const svelteViews = [
    "src/ui/home/CollectionsHomeView.svelte",
    "src/ui/collection/CollectionDetailView.svelte",
    "src/ui/creature/CreatureSheetView.svelte",
    "src/ui/editors/BulkImportView.svelte",
    "src/ui/editors/BulkResearchView.svelte",
    "src/ui/editors/EntryEditorView.svelte",
    "src/ui/editors/KnowledgeBoardView.svelte",
    "src/ui/editors/TierSettingsView.svelte",
  ];
  for (const viewPath of svelteViews) {
    const source = readFileSync(join(process.cwd(), viewPath), "utf8");
    assert.doesNotMatch(source, /library-brand|library-top-actions|library-creature-actions|is-color-/);
    assert.doesNotMatch(source, /@media\s*\(max-width:/, `Legacy viewport media query in ${viewPath}`);
  }

  const frameCss = readFileSync(join(process.cwd(), "styles/frame.css"), "utf8");
  assert.match(frameCss, /\.bestiary-app\s*>\s*\.window-resize-handle/);
  assert.match(frameCss, /\.bestiary-app:is\(\.minimized,\s*\.minimizing\)/);
  assert.doesNotMatch(frameCss, /bestiary-art-glint|\.bestiary-(?:frame|art)[^{]*::after/);

  const templateFiles = readdirSync(join(process.cwd(), "templates")).filter((name) => name.endsWith(".hbs"));
  assert.deepEqual(templateFiles, ["tile-editor.hbs"]);
  for (const name of templateFiles) {
    const html = readFileSync(join(process.cwd(), "templates", name), "utf8");
    assert.doesNotMatch(
      html,
      /class="[^"]*\b(?:library-search|library-eyebrow)(?:\s|")/,
      `Legacy class in ${name}`,
    );
  }

  const editorsCss = readFileSync(join(process.cwd(), "styles/editors.css"), "utf8");
  assert.match(editorsCss, /@container bestiary-window/, "Missing container query in editors.css");
  assert.doesNotMatch(editorsCss, /@media\s*\(max-width:/, "Legacy viewport media query in editors.css");

  const collectionDetail = readFileSync(
    join(process.cwd(), "src/ui/collection/CollectionDetailView.svelte"),
    "utf8",
  );
  assert.match(collectionDetail, /compareCollectionCards\(a,\s*b,\s*sortMode\)/);
  assert.match(collectionDetail, /\.bj-creature-tier\s*\{[^}]*margin-top:\s*auto/s);
  assert.doesNotMatch(collectionDetail, /\.bj-creature-name\s*\{[^}]*-webkit-line-clamp/s);
});

test("CollectionWorkspaceController updates family membership, visibility, and locks cleanly", async () => {
  const values = setupGame({
    players: [
      { id: "p1", name: "Alice", isGM: false },
      { id: "p2", name: "Bob", isGM: false },
    ],
  });
  const controller = new CollectionWorkspaceController({ element: null }, "forest");

  await controller.moveToFamily("Actor.goblin", "beasts");
  assert.equal(
    values.bestiaryData.sections[0].creatures.find((entry) => entry.uuid === "Actor.goblin").familyId,
    "beasts",
  );

  await controller.toggleVisibilityByUuid("Actor.goblin");
  assert.equal(
    values.bestiaryData.sections[0].creatures.find((entry) => entry.uuid === "Actor.goblin").hidden,
    true,
  );

  await controller.toggleLockByUuid("Actor.goblin", true);
  assert.equal(
    values.bestiaryData.sections[0].creatures.find((entry) => entry.uuid === "Actor.goblin").locked,
    true,
  );
});

test("Minimize CSS guards and viewport ceilings hold across styles", () => {
  const frameCss = readFileSync(join(process.cwd(), "styles/frame.css"), "utf8");
  assert.match(frameCss, /\.bestiary-app\.minimized\s*>\s*\.window-content/);
  assert.match(frameCss, /max-height:\s*calc\(100dvh - 16px\)/);
});

test("Window openers maximize minimized instances and switch creature rail tab cleanly", () => {
  setupGame();
  const calls = { maxBoard: 0, maxMain: 0, maxCreature: 0, frontCreature: 0, renderCreature: 0 };

  const fakeBoard = {
    _scope: "forest",
    minimized: true,
    render: () => {},
    maximize: () => {
      fakeBoard.minimized = false;
      calls.maxBoard += 1;
    },
    bringToFront: () => {},
  };
  foundry.applications.instances.set(BestiaryKnowledgeBoard.DEFAULT_OPTIONS.id, fakeBoard);

  BestiaryKnowledgeBoard.open("forest");
  assert.equal(calls.maxBoard, 1);

  foundry.applications.instances.delete(BestiaryKnowledgeBoard.DEFAULT_OPTIONS.id);

  const api = createApi();
  let closed = 0;
  api.mainApp = {
    rendered: true,
    minimized: true,
    maximize: () => {
      api.mainApp.minimized = false;
      calls.maxMain += 1;
    },
    bringToFront: () => {},
    close: () => {
      closed += 1;
    },
  };

  api.toggle();
  assert.equal(calls.maxMain, 1);
  assert.equal(closed, 0);

  api.toggle();
  assert.equal(closed, 1);

  const fakeCreature = {
    actorUuid: "Actor.wolf",
    rendered: true,
    minimized: true,
    _rail: "knowledge",
    render: () => {
      calls.renderCreature += 1;
    },
    maximize: () => {
      fakeCreature.minimized = false;
      calls.maxCreature += 1;
    },
    bringToFront: () => {
      calls.frontCreature += 1;
    },
  };
  BestiaryCreatureView._instances.add(fakeCreature);
  try {
    api.openCreature("Actor.wolf", { rail: "comments" });
    assert.equal(fakeCreature._rail, "comments");
    assert.equal(calls.renderCreature, 1);
    assert.equal(calls.maxCreature, 1);
    assert.equal(calls.frontCreature, 1);
  } finally {
    BestiaryCreatureView._instances.delete(fakeCreature);
  }
});

test("api.open and api.toggle wait for async render before calling bringToFront", async () => {
  setupGame();
  const api = createApi();
  let bringCalls = 0;

  api.mainApp = {
    rendered: false,
    element: null,
    minimized: false,
    async render() {
      await Promise.resolve();
      this.rendered = true;
      this.element = { style: {} };
      return this;
    },
    bringToFront() {
      // Mirrors Foundry ApplicationV2.bringToFront accessing this.element.style
      this.element.style.zIndex = "100";
      bringCalls += 1;
    },
  };

  await api.toggle();
  assert.equal(api.mainApp.rendered, true);
  assert.equal(bringCalls, 1);

  // If element stays null (e.g. closed mid-render), bringToFront is skipped safely.
  api.mainApp.rendered = false;
  api.mainApp.element = null;
  api.mainApp.render = async function () {
    return this;
  };
  await api.open();
  assert.equal(bringCalls, 1);
});
