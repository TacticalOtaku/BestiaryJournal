import test from "node:test";
import assert from "node:assert/strict";

function makeElement(tagName = "div") {
  const listeners = new Map();
  const children = [];
  const attributes = new Map();
  return {
    tagName: tagName.toUpperCase(),
    className: "",
    type: "",
    dataset: {},
    innerHTML: "",
    textContent: "",
    children,
    setAttribute(name, value) {
      attributes.set(name, String(value));
    },
    getAttribute(name) {
      return attributes.get(name) ?? null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    append(...nodes) {
      children.push(...nodes);
    },
    appendChild(node) {
      children.push(node);
      return node;
    },
    querySelector(selector) {
      if (selector === ".col.right") return this._rightColumn ?? null;
      if (selector === ".bestiary-hud-button") {
        return (
          children.find((child) => child.className?.split(/\s+/).includes("bestiary-hud-button")) ?? null
        );
      }
      return null;
    },
    click() {
      for (const fn of listeners.get("click") ?? []) fn();
    },
    get outerHTML() {
      return `<${this.tagName.toLowerCase()} class="${this.className}"></${this.tagName.toLowerCase()}>`;
    },
  };
}

test("Token HUD button appears only for bestiary creatures and posts the canonical bestiary UUID for their actors", async () => {
  const hooks = new Map();
  const createdMessages = [];
  const compendiumUuid = "Compendium.dnd5e.monsters.Actor.drowned";
  const worldCopy = {
    uuid: "Actor.worldDrowned",
    type: "npc",
    name: "Утопленник",
    _stats: { compendiumSource: compendiumUuid },
  };
  const stranger = {
    uuid: "Actor.stranger",
    type: "npc",
    name: "Случайный стражник",
  };

  globalThis.Hooks = {
    on: (name, fn) => hooks.set(name, fn),
    callAll: () => {},
  };
  globalThis.document = {
    createElement: (tag) => makeElement(tag),
  };
  globalThis.fromUuid = async (uuid) => {
    if (uuid === compendiumUuid) return { uuid: compendiumUuid, name: "Утопленник" };
    if (uuid === worldCopy.uuid) return worldCopy;
    if (uuid === stranger.uuid) return stranger;
    return null;
  };
  globalThis.ChatMessage = {
    getSpeaker: () => ({ alias: "Утопленник (2)" }),
    create: async (payload) => {
      createdMessages.push(payload);
    },
  };
  globalThis.game = {
    user: { id: "gm", isGM: true },
    i18n: { localize: (key) => key, has: () => false },
    actors: {
      get: (id) => (id === "worldDrowned" ? worldCopy : id === "stranger" ? stranger : null),
    },
    settings: {
      get: (_scope, key) =>
        key === "bestiaryData"
          ? {
              sections: [{ id: "undead", name: "Undead", sort: 0, creatures: [{ uuid: compendiumUuid }] }],
            }
          : {},
    },
  };

  const { registerActorIntegration } = await import("../../scripts/ui/actor-integration.js");
  registerActorIntegration();
  const renderTokenHUD = hooks.get("renderTokenHUD");
  assert.ok(renderTokenHUD);

  // Non-bestiary NPC: no button is added to Token HUD.
  const strangerCol = makeElement("div");
  const strangerHudHtml = makeElement("div");
  strangerHudHtml._rightColumn = strangerCol;
  renderTokenHUD(
    {
      document: {
        actor: {
          type: "npc",
          uuid: "Scene.1.Token.1.Actor.stranger",
          isToken: true,
          token: { baseActor: stranger },
        },
      },
    },
    strangerHudHtml,
  );
  assert.equal(strangerCol.children.length, 0);

  // Unlinked token of a world actor copied from a bestiary compendium entry: button appears and sends compendium UUID + sectionId.
  const drownedCol = makeElement("div");
  const drownedHudHtml = makeElement("div");
  drownedHudHtml._rightColumn = drownedCol;
  renderTokenHUD(
    {
      document: {
        actor: {
          type: "npc",
          uuid: "Scene.1.Token.2.Actor.worldDrowned",
          isToken: true,
          token: { actorId: "worldDrowned", baseActor: worldCopy },
        },
      },
    },
    drownedHudHtml,
  );
  assert.equal(drownedCol.children.length, 1);

  drownedCol.children[0].click();
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(createdMessages.length, 1);
  assert.deepEqual(createdMessages[0].flags["bestiary-journal"], {
    creatureUuid: compendiumUuid,
    sectionId: "undead",
  });

  const getHeaderControls = hooks.get("getHeaderControlsActorSheetV2");
  const controls = [];
  getHeaderControls({ document: worldCopy }, controls);
  assert.equal(controls.length, 1);
  assert.equal(controls[0].action, "bestiaryMenu");
});
