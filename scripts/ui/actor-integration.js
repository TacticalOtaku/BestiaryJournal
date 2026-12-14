import { BESTIARY_COMMANDS, canViewCreature, getEntryContexts } from "../core/bestiary-domain.js";
import { getBestiaryData, resolveBestiaryCreatureUuid } from "../foundry/bestiary-store.js";
import { getWorldResearchTiers } from "../foundry/creature-display.js";
import { runCommand } from "../foundry/command-feedback.js";
import { getPlayerUsers, localize } from "../foundry/foundry-runtime.js";
import { describeTier } from "../foundry/world/research.js";
import { postCreatureToChat } from "./creature-cards.js";
import { showContextMenu } from "./shared/ui-effects.js";

/** The actor the bestiary knows: an unlinked token's base actor, never its synthetic copy. */
function bestiaryActor(actor) {
  return actor?.isToken ? (actor.token?.baseActor ?? actor) : actor;
}

/**
 * What the bestiary offers for one actor: open it, add it to a collection, tell the party about it.
 * Players only get «Open», and only for a creature they can already open.
 */
function bestiaryMenuItems(actor) {
  const target = bestiaryActor(actor);
  if (target?.type !== "npc") return [];
  const data = getBestiaryData();
  const uuid = resolveBestiaryCreatureUuid(target, data) ?? target.uuid;
  const inBestiary = getEntryContexts(data, uuid).length > 0;
  const items = [];
  if (inBestiary && canViewCreature(data, uuid, game.user)) {
    items.push({
      label: localize("BESTIARY.Actor.Open"),
      icon: "fa-book-skull",
      onClick: () => game.bestiaryJournal?.openCreature(uuid),
    });
  }
  if (!game.user.isGM) return items;

  const missing = data.sections.filter((section) => !section.creatures.some((entry) => entry.uuid === uuid));
  if (missing.length && items.length) items.push({ separator: true });
  for (const section of missing) {
    items.push({
      label: game.i18n.format("BESTIARY.Actor.AddTo", { collection: section.name }),
      icon: "fa-folder-plus",
      disabled: section.locked,
      onClick: async () => {
        const result = await runCommand(
          {
            type: BESTIARY_COMMANDS.ADD_CREATURE,
            sectionId: section.id,
            uuid,
            label: target.name,
            thumb: target.img,
          },
          { unchanged: "BESTIARY.Lock.Blocked" },
        );
        if (result?.changed)
          ui.notifications.info(
            game.i18n.format("BESTIARY.AddedToCollection", { name: target.name, collection: section.name }),
          );
      },
    });
  }

  const players = getPlayerUsers();
  if (inBestiary && players.length) {
    items.push({ separator: true });
    const tiers = getWorldResearchTiers();
    for (const definition of tiers.slice(1)) {
      const info = describeTier(definition.value, tiers);
      items.push({
        label: game.i18n.format("BESTIARY.Actor.GrantParty", { tier: info.label }),
        icon: info.icon,
        onClick: () =>
          runCommand({
            type: BESTIARY_COMMANDS.SET_KNOWLEDGE,
            uuids: [uuid],
            userIds: players.map((user) => user.id),
            tier: definition.value,
            source: "gm",
          }),
      });
    }
  }
  return items;
}

function openBestiaryMenu(event, actor) {
  const items = bestiaryMenuItems(actor);
  if (!items.length) {
    ui.notifications.info(
      localize(game.user.isGM ? "BESTIARY.Actor.NoCollections" : "BESTIARY.CreatureUnavailable"),
    );
    return;
  }
  showContextMenu(event, items);
}

/** «Бестиарий…» in the actors directory, in an NPC sheet's ⋮ menu and on the token HUD. */
export function registerActorIntegration() {
  Hooks.on("getActorContextOptions", (directory, options) => {
    const actorOf = (li) => game.actors.get(li.closest("[data-entry-id]")?.dataset.entryId ?? "");
    options.push({
      label: "BESTIARY.Actor.Menu",
      icon: "fa-solid fa-book-skull",
      visible: (li) => actorOf(li)?.type === "npc",
      onClick: (event, li) => openBestiaryMenu(event, actorOf(li)),
    });
  });

  Hooks.on("getHeaderControlsActorSheetV2", (sheet, controls) => {
    if (sheet.document?.type !== "npc") return;
    controls.push({
      action: "bestiaryMenu",
      icon: "fa-solid fa-book-skull",
      label: "BESTIARY.Actor.Menu",
      onClick: (event) => openBestiaryMenu(event, sheet.document),
    });
  });

  Hooks.on("renderTokenHUD", (hud, html) => {
    const actor = hud.document?.actor;
    if (!game.user.isGM || actor?.type !== "npc") return;
    const target = bestiaryActor(actor) ?? hud.document?.baseActor ?? actor;
    if (!resolveBestiaryCreatureUuid(target, getBestiaryData())) return;
    const column = html.querySelector(".col.right");
    if (!column || column.querySelector(".bestiary-hud-button")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "control-icon bestiary-hud-button";
    button.dataset.tooltip = localize("BESTIARY.SendToChatParty");
    button.setAttribute("aria-label", localize("BESTIARY.SendToChatParty"));
    button.innerHTML = `<i class="fa-solid fa-book-skull" inert></i>`;
    button.addEventListener("click", () => {
      const data = getBestiaryData();
      const uuid = resolveBestiaryCreatureUuid(target, data);
      if (!uuid) {
        ui.notifications.warn(localize("BESTIARY.CreatureUnavailable"));
        return;
      }
      const sectionId = getEntryContexts(data, uuid)[0]?.section.id ?? null;
      postCreatureToChat({ uuid, sectionId });
    });
    column.append(button);
  });
}
