import {
  BESTIARY_COMMANDS,
  isSectionVisible,
  selectVisibleFamilies,
  selectVisibleSections,
} from "../core/bestiary-domain.js";
import { PARTY_VIEWER } from "../core/knowledge-lens.js";
import { getBestiaryData, getBestiaryKnowledge } from "../foundry/bestiary-store.js";
import { runCommand } from "../foundry/command-feedback.js";
import { confirmDialog, formatCount, localize, resolveUuid } from "../foundry/foundry-runtime.js";
import { exportBestiary, exportCreatureEntry } from "../foundry/world/transfer.js";
import { BestiaryBulkImport } from "./editors/bulk-import.js";
import { BestiaryBulkResearch } from "./editors/bulk-research.js";
import { postCreatureToChat } from "./creature-cards.js";
import { UNGROUPED_ID, buildCreatureRows, rowInputs, summarizeRows } from "./creature-rows.js";
import { BestiaryEntryEditor } from "./editors/entry-editor.js";
import { BestiaryKnowledgeBoard } from "./editors/knowledge-board.js";
import { buildFamilyGroups } from "./section-model.js";
import { BestiaryTileEditor } from "./editors/tile-editor.js";
import { showContextMenu } from "./shared/ui-effects.js";

/** Prepares template context for a collection workspace inside BestiaryApp. */
export async function prepareCollectionContext({
  sectionId,
  inputs: sharedInputs = null,
  prefetchedRows = null,
}) {
  const data = sharedInputs?.data ?? getBestiaryData();
  const knowledge = sharedInputs?.knowledge ?? getBestiaryKnowledge();
  const found = data.sections.find((item) => item.id === sectionId);
  const isGM = game.user.isGM;
  const section = found && isSectionVisible(found, game.user) ? found : null;
  if (!section) return { missing: true, creatures: [], groups: [] };

  const visibleSections = selectVisibleSections(data, game.user);
  const inputs = sharedInputs ?? (await rowInputs(visibleSections, { data, knowledge }));
  const creatures = prefetchedRows ?? buildCreatureRows([section], inputs);
  const families = selectVisibleFamilies(section, game.user);
  const groups = buildFamilyGroups(section, families, creatures, isGM, inputs.tiers);
  const { progress } = summarizeRows(creatures, inputs.tiers);

  return {
    missing: false,
    creatures,
    groups,
    isGM,
    sectionName: section.name,
    sectionId: section.id,
    sectionImage: section.image,
    sectionHidden: !!section.hidden,
    sectionLocked: !!section.locked,
    summaryCountLabel: formatCount("BESTIARY.Count.Creatures", creatures.length),
    progressLabel: progress ? game.i18n.format("BESTIARY.Progress.Known", progress) : "",
  };
}

/**
 * Interactive controller for a collection workspace (context menus, drag-drop,
 * family creation/deletion, bulk actions, and creature operations).
 */
export class CollectionWorkspaceController {
  constructor(host, sectionId = null) {
    this.host = host;
    this.sectionId = sectionId;
  }

  get element() {
    return this.host.element;
  }

  setSection(sectionId) {
    if (sectionId === this.sectionId) return;
    this.sectionId = sectionId;
  }

  openCreatureByUuid(uuid) {
    game.bestiaryJournal?.openCreature(uuid, { sectionId: this.sectionId });
  }

  async openSheetByUuid(uuid) {
    if (!game.user.isGM || !uuid) return;
    const actor = await resolveUuid(uuid);
    actor?.sheet.render({ force: true });
  }

  async sendToChatByUuid(uuid) {
    await postCreatureToChat({ uuid, sectionId: this.sectionId, viewer: PARTY_VIEWER });
  }

  openEntryEditorByUuid(uuid) {
    new BestiaryEntryEditor({ sectionId: this.sectionId, uuid }).render({ force: true });
  }

  showCollectionMenu(event, { includeBoard = true } = {}) {
    const section = getBestiaryData().sections.find((item) => item.id === this.sectionId);
    if (!section) return;
    const isHidden = !!section.hidden;
    const isLocked = !!section.locked;
    showContextMenu(event, [
      {
        label: localize("BESTIARY.Board.Title"),
        icon: "fa-table-cells",
        visible: includeBoard,
        onClick: () => BestiaryKnowledgeBoard.open(this.sectionId),
      },
      {
        label: localize("BESTIARY.BulkResearch.Title"),
        icon: "fa-sliders",
        onClick: () => this.openBulkResearch(),
      },
      { separator: true },
      {
        label: localize("BESTIARY.EditSection"),
        icon: "fa-pen",
        onClick: () => new BestiaryTileEditor({ mode: "section", tileData: section }).render({ force: true }),
      },
      {
        label: localize(isHidden ? "BESTIARY.ShowToPlayers" : "BESTIARY.HideFromPlayers"),
        icon: isHidden ? "fa-eye" : "fa-eye-slash",
        onClick: () =>
          runCommand({ type: BESTIARY_COMMANDS.TOGGLE_SECTION_VISIBILITY, sectionId: this.sectionId }),
      },
      {
        label: localize(isLocked ? "BESTIARY.Lock.Unlock" : "BESTIARY.Lock.Lock"),
        icon: isLocked ? "fa-lock-open" : "fa-lock",
        onClick: () =>
          runCommand({
            type: BESTIARY_COMMANDS.SET_SECTION_LOCK,
            sectionId: this.sectionId,
            locked: !isLocked,
          }),
      },
      {
        label: localize("BESTIARY.Transfer.ExportSection"),
        icon: "fa-file-export",
        onClick: () => this.exportSection(),
      },
      { separator: true },
      {
        label: localize("BESTIARY.DeleteSection"),
        icon: "fa-trash",
        danger: true,
        disabled: isLocked,
        onClick: async () => {
          const confirmed = await confirmDialog({
            title: localize("BESTIARY.DeleteSection"),
            yesLabel: localize("BESTIARY.DeleteSection"),
            content: `<p>${localize("BESTIARY.ConfirmDelete")}</p>`,
          });
          if (!confirmed) return;
          await runCommand(
            { type: BESTIARY_COMMANDS.DELETE_SECTION, sectionId: this.sectionId },
            { unchanged: "BESTIARY.Lock.Blocked" },
          );
        },
      },
    ]);
  }

  showFamilyMenu(event, familyId, { includeImport = true } = {}) {
    const section = getBestiaryData().sections.find((item) => item.id === this.sectionId);
    const family = section?.families.find((item) => item.id === familyId);
    if (!family) return;
    showContextMenu(event, [
      {
        label: localize("BESTIARY.Import.Title"),
        icon: "fa-layer-group",
        visible: includeImport,
        onClick: () => this.openBulkImport(familyId),
      },
      {
        label: localize("BESTIARY.BulkResearch.Title"),
        icon: "fa-sliders",
        onClick: () => this.openBulkResearch(familyId),
      },
      { separator: true },
      {
        label: localize("BESTIARY.Families.Edit"),
        icon: "fa-pen",
        onClick: () =>
          new BestiaryTileEditor({ mode: "family", sectionId: this.sectionId, tileData: family }).render({
            force: true,
          }),
      },
      {
        label: localize("BESTIARY.Families.Delete"),
        icon: "fa-trash",
        danger: true,
        onClick: () => this.deleteFamilyById(familyId),
      },
    ]);
  }

  showCreatureMenu(event, card) {
    const uuid = card.dataset.uuid;
    const isHidden = card.dataset.hidden === "true";
    const isLocked = card.dataset.locked === "true";
    const data = getBestiaryData();
    const section = data.sections.find((item) => item.id === this.sectionId);
    const families = selectVisibleFamilies(section, game.user);

    const items = [
      {
        label: localize("BESTIARY.OpenSheet"),
        icon: "fa-arrow-up-right-from-square",
        onClick: () => this.openSheetByUuid(uuid),
      },
      {
        label: localize("BESTIARY.SendToChatParty"),
        icon: "fa-message",
        onClick: () => this.sendToChatByUuid(uuid),
      },
      {
        label: localize("BESTIARY.Entry.Title"),
        icon: "fa-sliders",
        onClick: () => this.openEntryEditorByUuid(uuid),
      },
      {
        label: localize(isHidden ? "BESTIARY.ShowToPlayers" : "BESTIARY.HideFromPlayers"),
        icon: isHidden ? "fa-eye" : "fa-eye-slash",
        onClick: () => this.toggleVisibilityByUuid(uuid),
      },
      {
        label: localize(isLocked ? "BESTIARY.Lock.Unlock" : "BESTIARY.Lock.Lock"),
        icon: isLocked ? "fa-lock-open" : "fa-lock",
        onClick: () => this.toggleLockByUuid(uuid, !isLocked),
      },
    ];

    const currentFamilyId = section?.creatures?.find((entry) => entry.uuid === uuid)?.familyId ?? null;
    const moveItems = [];
    for (const family of families) {
      if (family.id === currentFamilyId) continue;
      moveItems.push({
        label: game.i18n.format("BESTIARY.Families.MoveTo", { name: family.name }),
        icon: "fa-folder-tree",
        onClick: () => this.moveToFamily(uuid, family.id),
      });
    }
    if (currentFamilyId) {
      moveItems.push({
        label: localize("BESTIARY.Families.MoveToNone"),
        icon: "fa-folder-minus",
        onClick: () => this.moveToFamily(uuid, null),
      });
    }
    if (moveItems.length) {
      items.push({ separator: true }, ...moveItems);
    }

    items.push({ separator: true });
    items.push({
      label: localize("BESTIARY.Transfer.ExportEntry"),
      icon: "fa-file-export",
      onClick: () => exportCreatureEntry(this.sectionId, uuid),
    });
    items.push({
      label: localize("BESTIARY.RemoveCreature"),
      icon: "fa-trash",
      danger: true,
      onClick: () => this.removeByUuid(uuid),
    });
    showContextMenu(event, items);
  }

  createFamily() {
    new BestiaryTileEditor({ mode: "family", sectionId: this.sectionId }).render({ force: true });
  }

  async deleteFamilyById(familyId) {
    const confirmed = await confirmDialog({
      title: localize("BESTIARY.Families.Delete"),
      yesLabel: localize("BESTIARY.Families.Delete"),
      content: `<p>${localize("BESTIARY.Families.ConfirmDelete")}</p>`,
    });
    if (!confirmed) return;
    await runCommand(
      {
        type: BESTIARY_COMMANDS.DELETE_FAMILY,
        sectionId: this.sectionId,
        familyId,
      },
      { unchanged: "BESTIARY.Lock.Blocked" },
    );
  }

  async moveToFamily(uuid, familyId) {
    await runCommand({
      type: BESTIARY_COMMANDS.MOVE_CREATURE,
      sectionId: this.sectionId,
      uuid,
      targetFamilyId: familyId,
    });
  }

  openBulkImport(familyId = "") {
    if (!game.user.isGM) return;
    new BestiaryBulkImport({
      sectionId: this.sectionId,
      familyId: familyId === UNGROUPED_ID ? "" : familyId,
    }).render({ force: true });
  }

  openBulkResearch(familyId = null) {
    if (!game.user.isGM) return;
    new BestiaryBulkResearch({
      sectionId: this.sectionId,
      familyId: familyId === UNGROUPED_ID ? null : familyId,
    }).render({ force: true });
  }

  exportSection() {
    exportBestiary({ sectionIds: [this.sectionId] });
  }

  async _onDrop(event, familyId, acceptMove = true) {
    let dropData;
    try {
      dropData = JSON.parse(event.dataTransfer.getData("text/plain"));
    } catch {
      return;
    }
    if (dropData.type === "Folder") return this._onDropFolder(dropData, familyId);
    if (dropData.type !== "Actor") return;

    if (dropData.bestiarySource === this.sectionId) {
      if (acceptMove) await this.moveToFamily(dropData.uuid, familyId);
      return;
    }

    const actor = await resolveUuid(dropData.uuid);
    if (!actor || actor.type !== "npc") {
      ui.notifications.warn(localize("BESTIARY.OnlyNpcActors"));
      return;
    }
    const section = getBestiaryData().sections.find((item) => item.id === this.sectionId);
    if (!section) return;
    if (section.creatures?.some((entry) => entry.uuid === actor.uuid)) {
      ui.notifications.info(game.i18n.format("BESTIARY.AlreadyInCollection", { name: actor.name }));
      return;
    }

    const result = await runCommand(
      {
        type: BESTIARY_COMMANDS.ADD_CREATURE,
        sectionId: this.sectionId,
        familyId,
        uuid: actor.uuid,
        label: actor.name,
        thumb: actor.img,
      },
      { unchanged: "BESTIARY.Lock.Blocked" },
    );
    if (!result?.changed) return;
    ui.notifications.info(
      game.i18n.format("BESTIARY.AddedToCollection", {
        name: actor.name,
        collection: section.name,
      }),
    );
  }

  async _onDropFolder(dropData, familyId) {
    const folder = dropData.uuid ? await resolveUuid(dropData.uuid) : game.folders?.get(dropData.id);
    if (!folder || folder.type !== "Actor") return;
    const actors = folder.contents.filter((actor) => actor.type === "npc");
    if (!actors.length) {
      ui.notifications.warn(localize("BESTIARY.Import.FolderEmpty"));
      return;
    }
    const present = new Set(
      getBestiaryData()
        .sections.find((item) => item.id === this.sectionId)
        ?.creatures.map((entry) => entry.uuid) ?? [],
    );
    const fresh = actors.filter((actor) => !present.has(actor.uuid));
    if (!fresh.length) {
      ui.notifications.info(localize("BESTIARY.Import.NothingNew"));
      return;
    }
    const result = await runCommand(
      {
        type: BESTIARY_COMMANDS.ADD_CREATURES,
        sectionId: this.sectionId,
        familyId,
        entries: fresh.map((actor) => ({ uuid: actor.uuid, label: actor.name, thumb: actor.img })),
      },
      { unchanged: "BESTIARY.Lock.Blocked" },
    );
    if (result?.changed)
      ui.notifications.info(game.i18n.format("BESTIARY.Import.Done", { count: fresh.length }));
  }

  async removeByUuid(uuid) {
    const section = getBestiaryData().sections.find((item) => item.id === this.sectionId);
    if (section?.locked || section?.creatures.find((item) => item.uuid === uuid)?.locked) {
      ui.notifications.warn(localize("BESTIARY.Lock.Blocked"));
      return;
    }
    const confirmed = await confirmDialog({
      title: localize("BESTIARY.RemoveCreature"),
      yesLabel: localize("BESTIARY.RemoveCreature"),
      content: `<p>${localize("BESTIARY.ConfirmRemoveCreature")}</p>`,
    });
    if (!confirmed) return;
    await runCommand(
      {
        type: BESTIARY_COMMANDS.REMOVE_CREATURE,
        sectionId: this.sectionId,
        uuid,
      },
      { unchanged: "BESTIARY.Lock.Blocked" },
    );
  }

  async toggleVisibilityByUuid(uuid) {
    await runCommand({
      type: BESTIARY_COMMANDS.TOGGLE_CREATURE_VISIBILITY,
      sectionId: this.sectionId,
      uuid,
    });
  }

  async toggleLockByUuid(uuid, locked) {
    await runCommand({
      type: BESTIARY_COMMANDS.SET_CREATURE_LOCK,
      sectionId: this.sectionId,
      uuid,
      locked,
    });
  }
}
