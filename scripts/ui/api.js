import { BESTIARY_COMMANDS, getUserTier } from "../core/bestiary-domain.js";
import {
  canUserViewBestiaryCreature,
  dispatchBestiaryCommand,
  getBestiaryData,
  getBestiaryKnowledge,
  resolveBestiaryCreatureUuid,
} from "../foundry/bestiary-store.js";
import { getWorldMaxResearchTier } from "../foundry/creature-display.js";
import { getPlayerUsers } from "../foundry/foundry-runtime.js";
import { BestiaryApp } from "./bestiary-app.js";
import { BestiaryCreatureView } from "./creature-view.js";
import { BestiaryKnowledgeBoard } from "./editors/knowledge-board.js";

/** The section a caller named by id or by its exact name. */
function findSectionRef(sectionRef) {
  const sections = getBestiaryData().sections;
  return (
    sections.find((section) => section.id === sectionRef) ??
    sections.find((section) => section.name === sectionRef) ??
    null
  );
}

/**
 * The public face of the module, for macros and other modules: `game.bestiaryJournal`, also
 * `game.modules.get("bestiary-journal").api`. Writes go through the authoritative GM like every other
 * change, so they reject (BestiaryCommandError) where the caller has no right to them. See API.md.
 */
export function createApi() {
  return {
    mainApp: null,

    async open() {
      if (!this.mainApp) this.mainApp = new BestiaryApp();
      await this.mainApp.render({ force: true });
      if (this.mainApp.minimized) await this.mainApp.maximize?.();
      if (this.mainApp.element !== null) this.mainApp.bringToFront?.();
      return this.mainApp;
    },
    close() {
      if (this.mainApp?.rendered) this.mainApp.close();
    },
    toggle() {
      if (this.mainApp?.rendered) {
        if (this.mainApp.minimized) {
          this.mainApp.maximize?.();
          if (this.mainApp.element !== null) this.mainApp.bringToFront?.();
        } else {
          this.close();
        }
      } else {
        return this.open();
      }
    },

    /** Opens a creature's card; `options.sectionId` picks the collection, `options.rail` the side tab. */
    openCreature(uuid, options = {}) {
      if (!uuid) return;
      const resolvedUuid = resolveBestiaryCreatureUuid(uuid) ?? uuid;
      if (!canUserViewBestiaryCreature(resolvedUuid)) {
        ui.notifications.warn(game.i18n.localize("BESTIARY.CreatureUnavailable"));
        return;
      }
      const current = [...BestiaryCreatureView._instances].find(
        (app) => app.actorUuid === resolvedUuid && app.rendered,
      );
      if (current) {
        if (options.rail && ["knowledge", "comments", "config"].includes(options.rail)) {
          current._rail = options.rail;
          current.render();
        }
        if (current.minimized) current.maximize?.();
        if (current.element !== null) current.bringToFront?.();
        return current;
      }
      const app = new BestiaryCreatureView({ uuid: resolvedUuid, ...options });
      app.render({ force: true });
      return app;
    },

    /** Opens a collection inside the unified Bestiary window by id or exact name. */
    openCollection(sectionRef) {
      const section = findSectionRef(sectionRef);
      if (!section) return null;
      if (!this.mainApp) this.mainApp = new BestiaryApp();
      this.mainApp.openCollection(section.id);
      return this.mainApp;
    },

    /** GM: the party knowledge board, optionally on one collection. */
    openKnowledgeBoard(sectionRef) {
      return BestiaryKnowledgeBoard.open(sectionRef ? (findSectionRef(sectionRef)?.id ?? "") : "");
    },

    /** Whether the actor has an entry in any collection. */
    isInBestiary(uuid) {
      return !!resolveBestiaryCreatureUuid(uuid);
    },

    /** Whether the current user may open the creature. */
    canView(uuid) {
      return canUserViewBestiaryCreature(uuid);
    },

    /** A user's tier for a creature: 0 unknown … max tier. */
    getTier(uuid, userId = game.user.id) {
      const resolvedUuid = resolveBestiaryCreatureUuid(uuid) ?? uuid;
      return getUserTier(getBestiaryKnowledge(), userId, resolvedUuid, getWorldMaxResearchTier());
    },

    /** GM: sets the tier of one or many creatures for some players, or for the whole party with "party". */
    grantKnowledge(uuids, userIds, tier) {
      const players = userIds === "party" ? getPlayerUsers().map((user) => user.id) : [].concat(userIds);
      return dispatchBestiaryCommand({
        type: BESTIARY_COMMANDS.SET_KNOWLEDGE,
        uuids: [].concat(uuids),
        userIds: players,
        tier: Number(tier),
        source: "gm",
      });
    },

    /** GM: adds an actor to a collection named by id or by name. */
    async addToCollection(uuid, sectionRef) {
      const section = findSectionRef(sectionRef);
      const actor = await fromUuid(uuid);
      if (!section || !actor) return { changed: false };
      return dispatchBestiaryCommand({
        type: BESTIARY_COMMANDS.ADD_CREATURE,
        sectionId: section.id,
        uuid: actor.uuid,
        label: actor.name,
        thumb: actor.img,
      });
    },
  };
}
