import { BESTIARY_COMMANDS, selectVisibleFamilies, selectVisibleSections } from "../core/bestiary-domain.js";
import { getBestiaryData, getBestiaryKnowledge } from "../foundry/bestiary-store.js";
import { runCommand } from "../foundry/command-feedback.js";
import { toggleFavoriteCreature } from "../foundry/client-preferences.js";
import { buildCreatureRows, rowInputs, summarizeRows } from "./creature-rows.js";
import { confirmDialog, localize } from "../foundry/foundry-runtime.js";
import { BestiaryTileEditor } from "./editors/tile-editor.js";
import { BestiaryKnowledgeBoard } from "./editors/knowledge-board.js";
import { exportBestiary } from "../foundry/world/transfer.js";
import { CollectionWorkspaceController, prepareCollectionContext } from "./collection-workspace.js";
import { showContextMenu } from "./shared/ui-effects.js";
import { destroySvelteView, renderSvelteHTML, replaceSvelteHTML } from "./shared/svelte-bridge.js";
import { stampTheme } from "../foundry/theme-root.js";

const { ApplicationV2 } = foundry.applications.api;

export class BestiaryApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "bestiary-main",
    classes: ["bestiary-journal", "bestiary-app", "bestiary-main"],
    tag: "div",
    window: { title: "BESTIARY.Title", icon: "fa-solid fa-book-open", resizable: true, minimizable: true },
    position: { width: 1240, height: 800 },
    actions: {
      createSection: function () {
        this._onCreateSection();
      },
      toggleFavorite: function (event, target) {
        this._onToggleFavorite(event, target);
      },
      openKnowledgeBoard: function () {
        BestiaryKnowledgeBoard.open(this._activeView === "collection" ? this._activeSectionId : "");
      },
    },
  };

  constructor(options = {}) {
    super(options);
    this._activeView = "overview";
    this._activeSectionId = null;
    this._collection = new CollectionWorkspaceController(this, null);
    this._svelteMount = null;
    this._svelteHost = null;
  }

  async openCollection(sectionId) {
    if (!sectionId) return this;
    this._activeView = "collection";
    this._activeSectionId = sectionId;
    this._collection.setSection(sectionId);
    await this.render({ force: true });
    if (this.minimized) await this.maximize?.();
    if (this.element !== null) this.bringToFront?.();
    return this;
  }

  async returnToHome() {
    this._activeView = "overview";
    this._activeSectionId = null;
    await this.render();
  }

  async _prepareContext() {
    const data = getBestiaryData();
    const knowledge = getBestiaryKnowledge();
    const isGM = game.user.isGM;
    const visibleSections = selectVisibleSections(data, game.user);
    if (this._activeView === "collection" && !visibleSections.some((s) => s.id === this._activeSectionId)) {
      this._activeView = "overview";
      this._activeSectionId = null;
    }

    const inputs = await rowInputs(visibleSections, { data, knowledge });
    const rowsBySection = new Map();
    const sections = this._buildSectionCards(visibleSections, inputs, rowsBySection);
    const isCollection = this._activeView === "collection";
    const collection = isCollection
      ? await prepareCollectionContext({
          sectionId: this._activeSectionId,
          inputs,
          prefetchedRows: rowsBySection.get(this._activeSectionId) ?? null,
        })
      : null;

    return {
      sections,
      isCollection,
      collection,
      isGM,
    };
  }

  _buildSectionCards(visibleSections, inputs, rowsBySection = null) {
    return visibleSections.map((section) => {
      const rows = buildCreatureRows([section], inputs);
      rowsBySection?.set(section.id, rows);
      // A player sees their own progress; the GM sees the party's, at the tier every player has reached.
      const { count, progress } = summarizeRows(rows, inputs.tiers);
      const updatedAt = Math.max(section.updatedAt ?? 0, ...rows.map((row) => row.addedAt));
      return {
        ...section,
        creatureCount: count,
        familyCount: selectVisibleFamilies(section, inputs.viewer).length,
        progress: progress
          ? { ...progress, label: game.i18n.format("BESTIARY.Progress.Known", progress) }
          : null,
        isHidden: !!section.hidden,
        isLocked: !!section.locked,
        isActive: this._activeView === "collection" && section.id === this._activeSectionId,
        searchText: section.name.toLocaleLowerCase(),
        creatureSearchText: rows.map((row) => row.searchText).join(" "),
        updatedLabel: updatedAt ? new Date(updatedAt).toLocaleDateString(game.i18n.lang) : "",
      };
    });
  }

  // ── Rendering ──

  _renderHTML(context) {
    return renderSvelteHTML("bestiary-library", context);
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
    super._onClose(options);
  }

  async refreshFromExternalUpdate(payload = {}) {
    const changed = payload.changed ?? {};
    if (
      changed.data ||
      changed.knowledge ||
      changed.creatures ||
      changed.seen ||
      changed.social ||
      changed.settings
    )
      await this.render();
  }

  openSectionContextMenu(event, sectionId, flags = {}) {
    if (!game.user.isGM || !sectionId) return;
    this._showSectionMenu(event, sectionId, {
      isHidden: !!flags.isHidden,
      isLocked: !!flags.isLocked,
    });
  }

  async reorderSections(order) {
    if (!game.user.isGM || !Array.isArray(order) || order.length < 2) return;
    await runCommand({ type: BESTIARY_COMMANDS.REORDER_SECTIONS, order });
  }

  _showSectionMenu(event, sectionId, { isHidden, isLocked }) {
    showContextMenu(event, [
      {
        label: localize("BESTIARY.EditSection"),
        icon: "fa-pen",
        onClick: () => this._editSectionById(sectionId),
      },
      {
        label: localize(isHidden ? "BESTIARY.ShowToPlayers" : "BESTIARY.HideFromPlayers"),
        icon: isHidden ? "fa-eye" : "fa-eye-slash",
        onClick: () => runCommand({ type: BESTIARY_COMMANDS.TOGGLE_SECTION_VISIBILITY, sectionId }),
      },
      {
        label: localize(isLocked ? "BESTIARY.Lock.Unlock" : "BESTIARY.Lock.Lock"),
        icon: isLocked ? "fa-lock-open" : "fa-lock",
        onClick: () => runCommand({ type: BESTIARY_COMMANDS.SET_SECTION_LOCK, sectionId, locked: !isLocked }),
      },
      { separator: true },
      {
        label: localize("BESTIARY.Transfer.ExportSection"),
        icon: "fa-file-export",
        onClick: () => exportBestiary({ sectionIds: [sectionId] }),
      },
      {
        label: localize("BESTIARY.DeleteSection"),
        icon: "fa-trash",
        danger: true,
        disabled: isLocked,
        onClick: () => this._deleteSectionById(sectionId),
      },
    ]);
  }

  // ── Actions ──

  _onCreateSection() {
    new BestiaryTileEditor({ mode: "section" }).render({ force: true });
  }

  async _onToggleFavorite(event, target) {
    event.stopPropagation();
    const uuid = target.closest("[data-uuid]")?.dataset.uuid;
    if (!uuid) return;
    await toggleFavoriteCreature(uuid);
    this.render();
  }

  _editSectionById(sectionId) {
    const section = getBestiaryData().sections.find((item) => item.id === sectionId);
    if (!section) return;
    new BestiaryTileEditor({ mode: "section", tileData: section }).render({ force: true });
  }

  async _deleteSectionById(sectionId) {
    const confirmed = await confirmDialog({
      title: localize("BESTIARY.DeleteSection"),
      yesLabel: localize("BESTIARY.DeleteSection"),
      content: `<p>${localize("BESTIARY.ConfirmDelete")}</p>`,
    });
    if (!confirmed) return;
    await runCommand(
      { type: BESTIARY_COMMANDS.DELETE_SECTION, sectionId },
      { unchanged: "BESTIARY.Lock.Blocked" },
    );
  }
}
