import { compareText } from "../../core/display-names.js";
import { BESTIARY_COMMANDS, getUserTier, isCreatureLocked } from "../../core/bestiary-domain.js";
import { maxResearchTier } from "../../core/research-model.js";
import { getBestiaryData, getBestiaryKnowledge } from "../../foundry/bestiary-store.js";
import { getWorldResearchTiers, translateTierText } from "../../foundry/creature-display.js";
import { runCommand } from "../../foundry/command-feedback.js";
import { getCreatureSummaries } from "../../foundry/world/creature-cache.js";
import { confirmDialog, formatCount, getPlayerUsers, localize } from "../../foundry/foundry-runtime.js";
import { describeTier } from "../../foundry/world/research.js";
import { stampTheme } from "../../foundry/theme-root.js";
import { destroySvelteView, renderSvelteHTML, replaceSvelteHTML } from "../shared/svelte-bridge.js";

const { ApplicationV2 } = foundry.applications.api;
const ALL = "";
const UNGROUPED = "__ungrouped__";

/**
 * The GM's view of what the party knows: one row per creature, a whole-party
 * quick-set column, and one column per player. Supports search, family filter,
 * and checkbox multi-select for batch updates.
 */
export class BestiaryKnowledgeBoard extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "bestiary-knowledge-board",
    classes: ["bestiary-journal", "bestiary-app", "bestiary-knowledge-board"],
    window: {
      title: "BESTIARY.Board.Title",
      icon: "fa-solid fa-table-cells",
      resizable: true,
      minimizable: true,
    },
    position: { width: 960, height: 680 },
  };

  constructor(options = {}) {
    super(options);
    this._scope = options.sectionId ?? ALL;
    this._family = ALL;
    this._svelteMount = null;
    this._svelteHost = null;
  }

  /** Opens the board, or brings it forward on the given collection. */
  static open(sectionId = ALL) {
    const current = foundry.applications.instances.get(this.DEFAULT_OPTIONS.id);
    if (current) {
      if (current._scope !== sectionId) {
        current._scope = sectionId;
        current._family = ALL;
      }
      current.render({ force: true });
      if (current.minimized) current.maximize?.();
      if (current.element !== null) current.bringToFront?.();
      return current;
    }
    const board = new this({ sectionId });
    board.render({ force: true });
    return board;
  }

  async _prepareContext() {
    const data = getBestiaryData();
    const knowledge = getBestiaryKnowledge();
    const players = getPlayerUsers();
    const tiers = getWorldResearchTiers();
    const maxTier = maxResearchTier(tiers);
    const sections = this._scope
      ? data.sections.filter((section) => section.id === this._scope)
      : data.sections;
    const families = this._scope ? (sections[0]?.families ?? []) : [];
    if (
      this._family &&
      this._family !== UNGROUPED &&
      !families.some((family) => family.id === this._family)
    ) {
      this._family = ALL;
    }

    const uuids = [
      ...new Set(
        sections.flatMap((section) =>
          section.creatures
            .filter((entry) => {
              if (!this._family) return true;
              if (this._family === UNGROUPED) return !entry.familyId;
              return entry.familyId === this._family;
            })
            .map((entry) => entry.uuid),
        ),
      ),
    ];
    const resolved = await getCreatureSummaries(uuids);
    const tierChoice = (selected) =>
      tiers.map((definition) => ({
        value: definition.value,
        label: translateTierText(definition.label),
        selected: definition.value === selected,
      }));

    const rows = uuids
      .filter((uuid) => resolved.get(uuid))
      .map((uuid) => {
        const creature = resolved.get(uuid);
        const locked = isCreatureLocked(data, uuid);
        const playerTiers = players.map((user) => getUserTier(knowledge, user.id, uuid, maxTier));
        const uniform =
          playerTiers.length > 0 && playerTiers.every((value) => value === playerTiers[0])
            ? playerTiers[0]
            : null;
        const uniformDef = uniform !== null ? (tiers[uniform] ?? tiers[0]) : null;
        return {
          uuid,
          name: creature.name,
          searchText: creature.name.toLocaleLowerCase(),
          img: creature.img,
          locked,
          partyKey: uniformDef?.key ?? "unknown",
          partyColor: uniformDef ? (uniformDef.color ?? uniformDef.key) : "",
          partyIsMixed: uniform === null,
          partyTier: uniform === null ? "" : String(uniform),
          partyOptions: [
            { value: "", label: localize("BESTIARY.Board.Mixed"), selected: uniform === null },
            ...tierChoice(uniform),
          ],
          cells: players.map((user, index) => {
            const tier = playerTiers[index];
            const definition = tiers[tier] ?? tiers[0];
            return {
              userId: user.id,
              key: definition.key,
              color: definition.color ?? definition.key,
              tier: String(tier),
              options: tierChoice(tier),
            };
          }),
        };
      })
      .sort((left, right) => compareText(left.name, right.name));

    const activeSection = this._scope ? (sections[0] ?? null) : null;
    return {
      players,
      rows,
      scopeId: this._scope,
      familyId: this._family,
      sectionName: activeSection?.name ?? "",
      sectionImg: activeSection?.image ?? "",
      hasFamilies: families.length > 0,
      families: [
        { id: ALL, label: localize("BESTIARY.Board.AllFamilies"), selected: !this._family },
        ...families.map((family) => ({
          id: family.id,
          label: family.name,
          selected: family.id === this._family,
        })),
        ...(families.length
          ? [
              {
                id: UNGROUPED,
                label: localize("BESTIARY.Families.Ungrouped"),
                selected: this._family === UNGROUPED,
              },
            ]
          : []),
      ],
      scopes: [
        { id: ALL, label: localize("BESTIARY.Board.AllCollections"), selected: !this._scope },
        ...data.sections.map((section) => ({
          id: section.id,
          label: section.name,
          selected: section.id === this._scope,
        })),
      ],
      tierOptions: tierChoice(Math.min(1, maxTier)),
    };
  }

  _renderHTML(context) {
    return renderSvelteHTML("bestiary-knowledge-board", context);
  }

  _replaceHTML(result, content) {
    return replaceSvelteHTML(this, result, content);
  }

  _onRender(context, options) {
    super._onRender(context, options);
    stampTheme(this.element);
  }

  _onClose(options) {
    destroySvelteView(this);
    return super._onClose(options);
  }

  setScope(scopeId) {
    this._scope = scopeId ?? ALL;
    this._family = ALL;
    if (this.rendered) this.render();
  }

  setFamily(familyId) {
    this._family = familyId ?? ALL;
    if (this.rendered) this.render();
  }

  setPartyTier(uuid, tier) {
    if (tier === "" || tier === null || tier === undefined) return;
    const userIds = getPlayerUsers().map((user) => user.id);
    if (!userIds.length) return;
    return runCommand(
      {
        type: BESTIARY_COMMANDS.SET_KNOWLEDGE,
        uuids: [uuid],
        userIds,
        tier: Number(tier),
        source: "gm",
        grantedBy: game.user.id,
      },
      { unchanged: "BESTIARY.Lock.Blocked" },
    );
  }

  setPlayerTier(uuid, userId, tier) {
    if (!userId || tier === "" || tier === null || tier === undefined) return;
    return runCommand(
      {
        type: BESTIARY_COMMANDS.SET_KNOWLEDGE,
        uuids: [uuid],
        userIds: [userId],
        tier: Number(tier),
        source: "gm",
      },
      { unchanged: "BESTIARY.Lock.Blocked" },
    );
  }

  async applyBulk({ uuids = [], tier, userId = "", confirm = false } = {}) {
    const userIds = userId ? [userId] : getPlayerUsers().map((user) => user.id);
    if (!uuids.length || !userIds.length) return false;
    const numericTier = Number(tier);
    if (confirm) {
      const tierLabel = describeTier(numericTier).label;
      const confirmed = await confirmDialog({
        title: localize("BESTIARY.Board.Apply"),
        yesLabel: localize("BESTIARY.Board.Apply"),
        content: `<p>${foundry.utils.escapeHTML(
          game.i18n.format("BESTIARY.Board.ConfirmBulk", {
            creatures: formatCount("BESTIARY.Count.Creatures", uuids.length),
            tier: tierLabel,
          }),
        )}</p>`,
      });
      if (!confirmed) return false;
    }
    await runCommand({
      type: BESTIARY_COMMANDS.SET_KNOWLEDGE,
      uuids,
      userIds,
      tier: numericTier,
      source: "gm",
      grantedBy: game.user.id,
    });
    return true;
  }
}
