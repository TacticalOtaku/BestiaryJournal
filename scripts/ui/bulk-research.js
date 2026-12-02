import {
  BESTIARY_COMMANDS,
  selectResearchTargets,
  summarizeResearchTargets,
} from "../core/bestiary-domain.js";
import { describeCommandError, dispatchBestiaryCommand, getBestiaryData } from "../foundry/bestiary-store.js";
import { localize } from "../foundry/foundry-runtime.js";
import { researchSkillOptions } from "../foundry/research.js";
import { allowedResearchSkills } from "../foundry/research-skills.js";
import { stampTheme } from "../foundry/theme-root.js";
import { destroySvelteView, renderSvelteHTML, replaceSvelteHTML } from "./svelte-bridge.js";

const { ApplicationV2 } = foundry.applications.api;

/** GM batch editor. One command persists all selected entries atomically. */
export class BestiaryBulkResearch extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "bestiary-bulk-research-{id}",
    classes: ["bestiary-journal", "bestiary-app", "bestiary-bulk-research"],
    tag: "form",
    window: { title: "BESTIARY.BulkResearch.Title", icon: "fa-solid fa-sliders", resizable: true },
    position: { width: 580, height: "auto" },
    form: {
      handler: function (event, form) {
        return this._submitSettings(form);
      },
      closeOnSubmit: false,
    },
  };

  constructor(options = {}) {
    super({ ...options, uniqueId: options.uniqueId ?? foundry.utils.randomID(16) });
    this.sectionId = options.sectionId;
    this.familyId = options.familyId;
    this._saving = false;
    this._svelteMount = null;
    this._svelteHost = null;
  }

  inspectScope(scope, familyId = "") {
    let targets;
    try {
      targets = selectResearchTargets(getBestiaryData(), {
        scope,
        sectionId: this.sectionId,
        familyId: familyId || null,
      });
    } catch {
      targets = [];
    }
    const summary = summarizeResearchTargets(targets, {
      allowedSkills: allowedResearchSkills(),
    });
    const count = targets.filter((target) => !target.locked).length;
    return {
      count,
      skipped: targets.length - count,
      dc: summary.dc,
      skills: summary.skills,
    };
  }

  async _prepareContext() {
    if (!game.user.isGM) throw new Error("This editor is reserved for the Game Master");
    const section = getBestiaryData().sections.find((item) => item.id === this.sectionId);
    const initialScope = this.familyId ? "family" : "section";
    const initialFamilyId = this.familyId ?? "";
    return {
      sectionName: section?.name ?? "",
      sectionImg: section?.image ?? section?.img ?? "",
      initialScope,
      initialFamilyId,
      saving: Boolean(this._saving),
      initialInspection: this.inspectScope(initialScope, initialFamilyId),
      scopes: [
        {
          value: "section",
          label: localize("BESTIARY.BulkResearch.Collection"),
          selected: initialScope === "section",
        },
        {
          value: "family",
          label: localize("BESTIARY.BulkResearch.Family"),
          selected: initialScope === "family",
        },
        { value: "all", label: localize("BESTIARY.BulkResearch.All") },
      ],
      families: [
        { id: "", name: localize("BESTIARY.Families.None"), selected: !this.familyId },
        ...(section?.families ?? []).map((family) => ({ ...family, selected: family.id === this.familyId })),
      ],
      skills: researchSkillOptions(),
    };
  }

  _renderHTML(context) {
    return renderSvelteHTML("bestiary-bulk-research", context);
  }

  _replaceHTML(result, content) {
    return replaceSvelteHTML(this, result, content);
  }

  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    if (this._svelteMount) return;
    this.element.addEventListener("change", (event) => {
      if (["scope", "familyId"].includes(event.target.name)) this._showCurrentSettings();
      this._syncForm();
    });
  }

  _onRender(context, options) {
    super._onRender(context, options);
    if (this._svelteMount) {
      stampTheme(this.element);
      return;
    }
    this._showCurrentSettings();
    this._syncForm();
  }

  _onClose(options) {
    destroySvelteView(this);
    return super._onClose(options);
  }

  async applySettings({ scope, familyId = "", dcMode = "keep", dcValue = 15, skillsMode = "keep", skills = [] } = {}) {
    if (!game.user.isGM || this._saving) return;
    const patch = {};
    if (dcMode === "auto") patch.dc = null;
    if (dcMode === "set") {
      const numericDc = Number(dcValue);
      if (!Number.isInteger(numericDc) || numericDc < 0 || numericDc > 100) {
        const dcInput = this.element?.querySelector('[name="dc"], .bj-research-dc-input');
        dcInput?.reportValidity?.();
        return;
      }
      patch.dc = numericDc;
    }
    if (skillsMode === "auto") patch.skills = [];
    if (skillsMode === "set") {
      patch.skills = [...skills];
      if (!patch.skills.length) {
        ui.notifications.warn(localize("BESTIARY.BulkResearch.PickSkill"));
        return;
      }
    }
    if (!Object.keys(patch).length) return;

    this._saving = true;
    if (this.rendered) this.render();
    try {
      await dispatchBestiaryCommand({
        type: BESTIARY_COMMANDS.BULK_UPDATE_RESEARCH,
        scope,
        sectionId: this.sectionId,
        familyId: familyId || null,
        patch,
      });
      ui.notifications.info(localize("BESTIARY.BulkResearch.Done"));
      await this.close();
    } catch (error) {
      ui.notifications.error(describeCommandError(error));
    } finally {
      this._saving = false;
      if (this.rendered && this._svelteMount) this.render();
    }
  }

  _targets(form = this.element) {
    try {
      return selectResearchTargets(getBestiaryData(), this._selection(form));
    } catch {
      return []; // A collection may have been deleted.
    }
  }

  /** Opens on the settings already in force, so the GM can see what was applied before. */
  _showCurrentSettings(form = this.element) {
    const { dc, skills } = summarizeResearchTargets(this._targets(form), {
      allowedSkills: allowedResearchSkills(),
    });
    for (const [name, current] of [
      ["dcMode", dc],
      ["skillsMode", skills],
    ]) {
      const select = form.querySelector(`[name="${name}"]`);
      select.value = ["set", "auto"].includes(current.mode) ? current.mode : "keep";
      select.querySelector('option[value="keep"]').textContent = localize(
        current.mode === "mixed" ? "BESTIARY.BulkResearch.KeepMixed" : "BESTIARY.BulkResearch.Keep",
      );
    }
    if (dc.mode === "set") form.querySelector('[name="dc"]').value = dc.value;
    for (const input of form.querySelectorAll('[name="skills"]')) {
      input.checked = skills.mode === "set" && skills.values.includes(input.value);
    }
  }

  _selection(form = this.element) {
    return {
      scope: form.querySelector('[name="scope"]').value,
      sectionId: this.sectionId,
      familyId: form.querySelector('[name="familyId"]').value || null,
    };
  }

  _syncForm() {
    const form = this.element;
    const selection = this._selection(form);
    const dcMode = form.querySelector('[name="dcMode"]').value;
    const skillsMode = form.querySelector('[name="skillsMode"]').value;
    const dc = form.querySelector('[name="dc"]');
    dc.disabled = dcMode !== "set";
    dc.required = dcMode === "set";
    form.querySelector("[data-dc-value]").hidden = dcMode !== "set";
    form.querySelector("[data-family-field]").hidden = selection.scope !== "family";
    const skills = form.querySelector("[data-skills]");
    skills.hidden = skillsMode !== "set";
    skills.disabled = skillsMode !== "set";
    const targets = this._targets(form);
    const count = targets.filter((target) => !target.locked).length;
    form.querySelector("[data-summary]").textContent = game.i18n.format("BESTIARY.BulkResearch.Summary", {
      count,
      skipped: targets.length - count,
    });
    form.querySelector('[type="submit"]').disabled = !count || (dcMode === "keep" && skillsMode === "keep");
  }

  async _submitSettings(form) {
    if (!game.user.isGM || this._saving) return;
    const patch = {};
    const dcMode = form.querySelector('[name="dcMode"]').value;
    const skillsMode = form.querySelector('[name="skillsMode"]').value;
    if (dcMode === "auto") patch.dc = null;
    if (dcMode === "set") {
      const field = form.querySelector('[name="dc"]');
      if (!field.reportValidity()) return;
      patch.dc = Number(field.value);
    }
    if (skillsMode === "auto") patch.skills = [];
    if (skillsMode === "set") {
      patch.skills = [...form.querySelectorAll('[name="skills"]:checked')].map((input) => input.value);
      if (!patch.skills.length) {
        ui.notifications.warn(localize("BESTIARY.BulkResearch.PickSkill"));
        return;
      }
    }
    if (!Object.keys(patch).length) return;
    this._saving = true;
    form.querySelector('[type="submit"]').disabled = true;
    try {
      await dispatchBestiaryCommand({
        type: BESTIARY_COMMANDS.BULK_UPDATE_RESEARCH,
        ...this._selection(form),
        patch,
      });
      ui.notifications.info(localize("BESTIARY.BulkResearch.Done"));
      await this.close();
    } catch (error) {
      ui.notifications.error(describeCommandError(error));
    } finally {
      this._saving = false;
      if (this.element?.querySelector('[name="scope"]')) this._syncForm();
    }
  }
}
