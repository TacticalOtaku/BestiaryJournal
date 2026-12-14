import {
  canUserViewBestiaryCreature,
  getBestiaryData,
  getBestiaryKnowledge,
} from "../foundry/bestiary-store.js";
import { getWorldBlockTiers, getWorldResearchTiers } from "../foundry/creature-display.js";
import { getPlayerUsers } from "../foundry/foundry-runtime.js";
import { hydrateBestiaryChatCard } from "./creature-cards.js";

const MODULE_ID = "bestiary-journal";
const bestiaryChatLinks = new Set();
const bestiaryChatCards = new Set();

function buildChatRefreshSnapshot() {
  return {
    data: getBestiaryData(),
    knowledge: getBestiaryKnowledge(),
    tiers: getWorldResearchTiers(),
    worldTiers: getWorldBlockTiers(),
    players: getPlayerUsers(),
    resolvedActors: new Map(),
  };
}

/** Activates bestiary creature links and per-viewer chat cards inside chat log & popouts. */
export function registerBestiaryChatLinks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const cards = html.querySelectorAll(".bestiary-chat-card");
    const links = html.querySelectorAll("a.bestiary-creature-link");
    if (!cards.length && !links.length) return;

    const flaggedUuid = message.getFlag(MODULE_ID, "creatureUuid");
    const flaggedSectionId = message.getFlag(MODULE_ID, "sectionId") ?? null;
    const snapshot = cards.length ? buildChatRefreshSnapshot() : { data: getBestiaryData() };

    for (const card of cards) {
      const uuid = card.dataset.bestiaryCreatureUuid || flaggedUuid;
      const sectionId = card.dataset.bestiarySectionId || flaggedSectionId;
      if (!uuid) continue;
      card.dataset.bestiaryCreatureUuid = uuid;
      if (sectionId) card.dataset.bestiarySectionId = sectionId;
      bestiaryChatCards.add(card);
      hydrateBestiaryChatCard(card, { uuid, sectionId, viewer: game.user, ...snapshot });
    }

    for (const link of links) {
      const uuid = link.dataset.bestiaryCreatureUuid || flaggedUuid;
      if (!uuid) continue;
      link.dataset.bestiaryCreatureUuid = uuid;
      bestiaryChatLinks.add(link);
      refreshBestiaryChatLink(link, snapshot.data);
      if (!link.dataset.bestiaryBound) {
        link.dataset.bestiaryBound = "true";
        link.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          game.bestiaryJournal?.openCreature(uuid);
        });
      }
    }
  });
}

function refreshBestiaryChatLink(link, data) {
  const canView = canUserViewBestiaryCreature(link.dataset.bestiaryCreatureUuid, game.user, data);
  link.classList.toggle("is-disabled", !canView);
  if (canView) {
    link.removeAttribute("aria-disabled");
    link.removeAttribute("title");
    delete link.dataset.tooltip;
  } else {
    const unavailable = game.i18n.localize("BESTIARY.CreatureUnavailable");
    link.setAttribute("aria-disabled", "true");
    link.title = unavailable;
    link.dataset.tooltip = unavailable;
  }
}

export function refreshBestiaryChatLinks() {
  if (bestiaryChatCards.size === 0 && bestiaryChatLinks.size === 0) return;
  const snapshot = bestiaryChatCards.size ? buildChatRefreshSnapshot() : { data: getBestiaryData() };
  for (const card of bestiaryChatCards) {
    if (!card.isConnected) {
      bestiaryChatCards.delete(card);
      continue;
    }
    const uuid = card.dataset.bestiaryCreatureUuid;
    const sectionId = card.dataset.bestiarySectionId || null;
    if (uuid) hydrateBestiaryChatCard(card, { uuid, sectionId, viewer: game.user, ...snapshot });
  }
  for (const link of bestiaryChatLinks) {
    if (!link.isConnected) {
      bestiaryChatLinks.delete(link);
      continue;
    }
    refreshBestiaryChatLink(link, snapshot.data);
  }
}
