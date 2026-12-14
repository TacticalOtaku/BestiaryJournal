import { BESTIARY_COMMANDS } from "../../core/bestiary-domain.js";
import { runCommand } from "../../foundry/command-feedback.js";
import { stampTheme } from "../../foundry/theme-root.js";
import { localize, openFilePicker } from "../../foundry/foundry-runtime.js";
import { destroySvelteView, renderSvelteHTML, replaceSvelteHTML } from "../shared/svelte-bridge.js";

const { ApplicationV2 } = foundry.applications.api;

/**
 * Creates and edits both collections and the families nested inside them —
 * the two share the same shape (name, cover, hidden), so they share one form.
 */
export class BestiaryTileEditor extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "bestiary-tile-editor-{id}",
    classes: ["bestiary-journal", "bestiary-app", "bestiary-tile-editor"],
    window: { title: "BESTIARY.CreateSection", icon: "fa-solid fa-plus-circle", resizable: false },
    position: { width: 540, height: "auto" },
  };

  constructor(options = {}) {
    const mode = options.mode === "family" ? "family" : "section";
    const isEdit = !!options.tileData;
    const uniqueId = options.uniqueId ?? foundry.utils.randomID(16);
    super(
      foundry.utils.mergeObject(
        { ...options, uniqueId },
        {
          window: {
            title: isEdit
              ? mode === "family"
                ? "BESTIARY.Families.Edit"
                : "BESTIARY.EditSection"
              : mode === "family"
                ? "BESTIARY.Families.Create"
                : "BESTIARY.CreateSection",
          },
        },
      ),
    );
    this.mode = mode;
    this.sectionId = options.sectionId ?? null;
    this.tileData = options.tileData ?? null;
    this._saving = false;
    this._svelteMount = null;
    this._svelteHost = null;
  }

  async _prepareContext() {
    return {
      fieldId: this.id ?? "bestiary-tile-editor",
      isFamily: this.mode === "family",
      image: this.tileData?.image ?? "",
      name: this.tileData?.name ?? "",
      isEdit: !!this.tileData,
      hidden: !!this.tileData?.hidden,
      saving: Boolean(this._saving),
      nameLabel: this.mode === "family" ? "BESTIARY.Families.Name" : "BESTIARY.SectionName",
      imageLabel: this.mode === "family" ? "BESTIARY.Families.Image" : "BESTIARY.SectionImage",
      hint: this.mode === "family" ? "BESTIARY.Families.Hint" : "BESTIARY.CollectionsHint",
    };
  }

  _renderHTML(context) {
    return renderSvelteHTML("bestiary-tile-editor", context);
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

  pickImage(current, onPicked) {
    openFilePicker({
      type: "image",
      current: current ?? "",
      callback: (path) => onPicked?.(path ?? ""),
    });
  }

  async saveTile({ name = "", image = "", hidden = false } = {}) {
    if (this._saving) return false;
    const patch = {
      name: String(name ?? "").trim(),
      image: image || "",
      hidden: !!hidden,
    };
    if (!patch.name) {
      ui.notifications.warn(localize("BESTIARY.Errors.NameRequired"));
      return false;
    }

    this._saving = true;
    if (this.rendered) this.render();
    try {
      let result;
      if (this.mode === "family") {
        result = await runCommand(
          this.tileData
            ? {
                type: BESTIARY_COMMANDS.UPDATE_FAMILY,
                sectionId: this.sectionId,
                familyId: this.tileData.id,
                patch,
              }
            : {
                type: BESTIARY_COMMANDS.CREATE_FAMILY,
                sectionId: this.sectionId,
                family: patch,
              },
          { unchanged: "BESTIARY.Lock.Blocked" },
        );
      } else {
        result = await runCommand(
          this.tileData
            ? { type: BESTIARY_COMMANDS.UPDATE_SECTION, sectionId: this.tileData.id, patch }
            : { type: BESTIARY_COMMANDS.CREATE_SECTION, section: patch },
          { unchanged: "BESTIARY.Lock.Blocked" },
        );
      }
      if (result?.changed) {
        await this.close();
        return true;
      }
      return false;
    } finally {
      this._saving = false;
      if (this.rendered) this.render();
    }
  }
}
