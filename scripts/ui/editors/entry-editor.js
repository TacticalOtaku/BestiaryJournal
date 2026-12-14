import { BESTIARY_COMMANDS, selectVisibleFamilies } from "../../core/bestiary-domain.js";
import { getBestiaryData } from "../../foundry/bestiary-store.js";
import { runCommand } from "../../foundry/command-feedback.js";
import { getCreatureSummary } from "../../foundry/world/creature-cache.js";
import { buildImageView } from "../../core/image-framing.js";
import { researchSkillOptions, skillLabel } from "../../foundry/world/research.js";
import { localize } from "../../foundry/foundry-runtime.js";
import { suggestResearchDc, suggestResearchSkill } from "../../core/research-model.js";
import { stampTheme } from "../../foundry/theme-root.js";
import { destroySvelteView, renderSvelteHTML, replaceSvelteHTML } from "../shared/svelte-bridge.js";

const { ApplicationV2 } = foundry.applications.api;

/**
 * Per-entry settings a GM controls: which family it belongs to, how the art is
 * framed, the identification DC, and the visibility/lock flags.
 */
export class BestiaryEntryEditor extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "bestiary-entry-editor-{id}",
    classes: ["bestiary-journal", "bestiary-app", "bestiary-entry-editor"],
    window: { title: "BESTIARY.Entry.Title", icon: "fa-solid fa-sliders", resizable: true },
    position: { width: 720, height: "auto" },
  };

  constructor(options = {}) {
    const uniqueId = options.uniqueId ?? foundry.utils.randomID(16);
    super({ ...options, uniqueId });
    this.sectionId = options.sectionId;
    this.uuid = options.uuid;
    this._draft = null;
    this._creature = null;
    this._saving = false;
    this._svelteMount = null;
    this._svelteHost = null;
  }

  get entry() {
    const section = getBestiaryData().sections.find((item) => item.id === this.sectionId);
    return section?.creatures.find((item) => item.uuid === this.uuid) ?? null;
  }

  async _prepareContext() {
    const data = getBestiaryData();
    const section = data.sections.find((item) => item.id === this.sectionId);
    const entry = this.entry;
    if (!entry) return { error: true };

    this._creature ??= await getCreatureSummary(this.uuid);
    this._draft ??= foundry.utils.deepClone(entry);

    const preview = buildImageView(this._draft, this._creature ?? {});
    const tokenSrc = this._creature?.prototypeToken;

    return {
      error: false,
      fieldId: this.id ?? "bestiary-entry-editor",
      name: this._creature?.name ?? this._draft.label ?? this.uuid,
      sectionName: section?.name ?? "",
      families: [
        { id: "", name: game.i18n.localize("BESTIARY.Families.None"), selected: !this._draft.familyId },
        ...selectVisibleFamilies(section, game.user).map((family) => ({
          id: family.id,
          name: family.name,
          selected: family.id === this._draft.familyId,
        })),
      ],
      imageSource: this._draft.image.source,
      isPortraitSource: this._draft.image.source === "portrait",
      portraitSrc: this._creature?.img ?? this._draft.thumb ?? "",
      tokenSrc: tokenSrc ?? "",
      hasToken: !!tokenSrc && tokenSrc !== this._creature?.img,
      fit: this._draft.image.fit,
      isCover: this._draft.image.fit === "cover",
      focusX: this._draft.image.focusX,
      focusY: this._draft.image.focusY,
      preview,
      saving: Boolean(this._saving),
      dc: this._draft.research.dc ?? "",
      dcPlaceholder: suggestResearchDc(this._creature?.cr),
      // Only explicit picks are ticked; with none, the automatic skill applies
      // and saving must not quietly pin it.
      skills: researchSkillOptions(this._draft.research.skills ?? []),
      autoSkillLabel: game.i18n.format("BESTIARY.Research.SkillsAuto", {
        skill: skillLabel(suggestResearchSkill(this._creature?.creatureTypeKey)),
      }),
      hidden: !!this._draft.hidden,
      locked: !!this._draft.locked,
    };
  }

  _renderHTML(context) {
    return renderSvelteHTML("bestiary-entry-editor", context);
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

  async saveEntry({
    familyId = "",
    imageSource = "portrait",
    fit = "cover",
    focusX = 50,
    focusY = 50,
    dc = "",
    skills = [],
    hidden = false,
    locked = false,
  } = {}) {
    if (this._saving) return;
    const wasLocked = !!this.entry?.locked;
    const wantsLocked = !!locked;
    const fx = Number(focusX);
    const fy = Number(focusY);
    const patch = {
      familyId: familyId || null,
      hidden: !!hidden,
      image: {
        source: imageSource === "token" ? "token" : "portrait",
        fit: fit === "cover" ? "cover" : "contain",
        focusX: Math.max(0, Math.min(100, Math.round(Number.isFinite(fx) ? fx : 50))),
        focusY: Math.max(0, Math.min(100, Math.round(Number.isFinite(fy) ? fy : 50))),
      },
      research: {
        dc: dc === "" || dc === null || dc === undefined ? null : Number(dc),
        skills: [...skills].filter(Boolean),
      },
    };

    this._saving = true;
    if (this.rendered) this.render();
    try {
      if (wasLocked && !(await this._setLock(false))) return;
      const result = await runCommand({
        type: BESTIARY_COMMANDS.UPDATE_CREATURE_ENTRY,
        sectionId: this.sectionId,
        uuid: this.uuid,
        patch,
      });
      if (wantsLocked) await this._setLock(true);
      if (result?.changed) await this.close();
      else if (result) ui.notifications.warn(localize("BESTIARY.Lock.Blocked"));
    } finally {
      this._saving = false;
      if (this.rendered) this.render();
    }
  }

  async _setLock(locked) {
    const result = await runCommand({
      type: BESTIARY_COMMANDS.SET_CREATURE_LOCK,
      sectionId: this.sectionId,
      uuid: this.uuid,
      locked,
    });
    return !!result;
  }
}
