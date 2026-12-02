import { BESTIARY_COMMANDS, selectVisibleFamilies } from "../core/bestiary-domain.js";
import { getBestiaryData } from "../foundry/bestiary-store.js";
import { runCommand } from "../foundry/command-feedback.js";
import { getCreatureData } from "../foundry/creature-cache.js";
import { buildImageView } from "../core/image-framing.js";
import { researchSkillOptions, skillLabel } from "../foundry/research.js";
import { localize } from "../foundry/foundry-runtime.js";
import { suggestResearchDc, suggestResearchSkill } from "../core/research-model.js";
import { stampTheme } from "../foundry/theme-root.js";
import { destroySvelteView, renderSvelteHTML, replaceSvelteHTML } from "./svelte-bridge.js";

const { ApplicationV2 } = foundry.applications.api;

/**
 * Per-entry settings a GM controls: which family it belongs to, how the art is
 * framed, the identification DC, and the visibility/lock flags.
 */
export class BestiaryEntryEditor extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "bestiary-entry-editor-{id}",
    classes: ["bestiary-journal", "bestiary-app", "bestiary-entry-editor"],
    tag: "form",
    window: { title: "BESTIARY.Entry.Title", icon: "fa-solid fa-sliders", resizable: true },
    position: { width: 720, height: "auto" },
    form: {
      handler: function (event, form, formData) {
        return this._onFormSubmit(event, form, formData);
      },
      submitOnChange: false,
      // Closed by the handler once the change is saved, so a refused save keeps the draft.
      closeOnSubmit: false,
    },
    actions: {
      setImageSource: function (event, target) {
        this._onSetImageSource(event, target);
      },
      setFit: function (event, target) {
        this._onSetFit(event, target);
      },
      centerFocus: function () {
        this._setFocus(50, 50);
      },
      suggestDc: function () {
        this._onSuggestDc();
      },
    },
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

    this._creature ??= await getCreatureData(this.uuid);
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

  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    if (this._svelteMount) return;
    // The outer form survives re-renders; bind field tracking once and preserve draft edits.
    this.element.addEventListener("change", () => this._captureForm());
  }

  _onRender(context, options) {
    super._onRender(context, options);
    if (this._svelteMount) {
      stampTheme(this.element);
      return;
    }
    if (context.error) return;
    this._activateFocusPicker();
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
      if (this.rendered && this._svelteMount) this.render();
    }
  }

  _captureForm() {
    const form = this.element;
    if (!this._draft || !form?.querySelector) return;
    const value = (name) => form.querySelector(`[name="${name}"]`);
    this._draft.familyId = value("familyId")?.value || null;
    const dc = value("dc")?.value;
    this._draft.research.dc = dc === "" || dc === undefined ? null : Number(dc);
    this._draft.research.skills = [...form.querySelectorAll('[name="skills"]:checked')].map(
      (input) => input.value,
    );
    this._draft.hidden = !!value("hidden")?.checked;
    this._draft.locked = !!value("locked")?.checked;
  }

  /** Click or drag on the preview to place the focal point. */
  _activateFocusPicker() {
    const stage = this.element.querySelector(".entry-focus-stage");
    if (!stage) return;
    let dragging = false;

    const apply = (event) => {
      const bounds = stage.getBoundingClientRect();
      const x = ((event.clientX - bounds.left) / bounds.width) * 100;
      const y = ((event.clientY - bounds.top) / bounds.height) * 100;
      this._setFocus(x, y);
    };

    stage.addEventListener("pointerdown", (event) => {
      dragging = true;
      stage.setPointerCapture(event.pointerId);
      apply(event);
    });
    stage.addEventListener("pointermove", (event) => {
      if (dragging) apply(event);
    });
    stage.addEventListener("pointerup", (event) => {
      dragging = false;
      stage.releasePointerCapture(event.pointerId);
    });
    stage.addEventListener("pointercancel", () => {
      dragging = false;
    });
  }

  _setFocus(x, y) {
    const focusX = Math.max(0, Math.min(100, Math.round(x)));
    const focusY = Math.max(0, Math.min(100, Math.round(y)));
    this._draft.image.focusX = focusX;
    this._draft.image.focusY = focusY;
    this._draft.image.fit = "cover";
    this._syncPreview();
  }

  _onSetImageSource(event, target) {
    this._draft.image.source = target.dataset.source === "token" ? "token" : "portrait";
    for (const button of this.element.querySelectorAll("[data-source]")) {
      const active = button.dataset.source === this._draft.image.source;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    this._syncPreview();
  }

  _onSetFit(event, target) {
    this._draft.image.fit = target.dataset.fit === "cover" ? "cover" : "contain";
    this._syncPreview();
  }

  _syncPreview() {
    const preview = buildImageView(this._draft, this._creature ?? {});
    const frame = this.element.querySelector(".entry-focus-stage .bestiary-frame");
    const image = this.element.querySelector(".entry-focus-stage .bestiary-frame img");
    const dot = this.element.querySelector(".entry-focus-dot");

    if (frame) frame.className = preview.frameClass;
    if (image) {
      image.setAttribute("style", preview.imageStyle);
      if (image.getAttribute("src") !== preview.src) image.src = preview.src;
    }
    if (dot) {
      dot.style.left = `${preview.focusX}%`;
      dot.style.top = `${preview.focusY}%`;
      dot.classList.toggle("is-active", preview.fit === "cover");
    }
    for (const button of this.element.querySelectorAll("[data-fit]")) {
      const active = button.dataset.fit === preview.fit;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  }

  _onSuggestDc() {
    const input = this.element.querySelector('input[name="dc"]');
    if (input) input.value = String(suggestResearchDc(this._creature?.cr));
    this._captureForm();
  }

  async _onFormSubmit(event, form, formData) {
    const data = foundry.utils.expandObject(formData.object);
    const skills = [].concat(data.skills ?? []).filter(Boolean);
    const wasLocked = !!this.entry?.locked;
    const wantsLocked = !!data.locked;
    const patch = {
      familyId: data.familyId || null,
      hidden: !!data.hidden,
      image: {
        source: this._draft.image.source,
        fit: this._draft.image.fit,
        focusX: this._draft.image.focusX,
        focusY: this._draft.image.focusY,
      },
      research: {
        dc: data.dc === "" || data.dc === null || data.dc === undefined ? null : Number(data.dc),
        skills,
      },
    };

    // A locked entry refuses edits, so lift the lock around the update and
    // put it back even if the update itself is rejected.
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
