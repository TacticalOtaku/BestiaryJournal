import "../scripts/main.js";
import { registerSvelteView } from "../scripts/ui/shared/svelte-bridge.js";
import { mountSvelteComponent } from "./ui/mount-svelte.svelte.js";
import CreatureSheetView from "./ui/creature/CreatureSheetView.svelte";
import BulkImportView from "./ui/editors/BulkImportView.svelte";
import BulkResearchView from "./ui/editors/BulkResearchView.svelte";
import EntryEditorView from "./ui/editors/EntryEditorView.svelte";
import KnowledgeBoardView from "./ui/editors/KnowledgeBoardView.svelte";
import ShareDialogView from "./ui/editors/ShareDialogView.svelte";
import TierSettingsView from "./ui/editors/TierSettingsView.svelte";
import TileEditorView from "./ui/editors/TileEditorView.svelte";
import BestiaryMainShell from "./ui/library/BestiaryMainShell.svelte";

registerSvelteView("bestiary-library", (target, props) =>
  mountSvelteComponent(BestiaryMainShell, target, props),
);

registerSvelteView("bestiary-creature-view", (target, props) =>
  mountSvelteComponent(CreatureSheetView, target, props),
);

registerSvelteView("bestiary-bulk-import", (target, props) =>
  mountSvelteComponent(BulkImportView, target, props),
);

registerSvelteView("bestiary-knowledge-board", (target, props) =>
  mountSvelteComponent(KnowledgeBoardView, target, props),
);

registerSvelteView("bestiary-bulk-research", (target, props) =>
  mountSvelteComponent(BulkResearchView, target, props),
);

registerSvelteView("bestiary-entry-editor", (target, props) =>
  mountSvelteComponent(EntryEditorView, target, props),
);

registerSvelteView("bestiary-tier-settings", (target, props) =>
  mountSvelteComponent(TierSettingsView, target, props),
);

registerSvelteView("bestiary-share-dialog", (target, props) =>
  mountSvelteComponent(ShareDialogView, target, props),
);

registerSvelteView("bestiary-tile-editor", (target, props) =>
  mountSvelteComponent(TileEditorView, target, props),
);
