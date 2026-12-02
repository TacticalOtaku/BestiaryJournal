<script>
  import { untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import SortSelect from "../shared/SortSelect.svelte";
  import {
    DEFAULT_GLOW_DARK,
    DEFAULT_GLOW_LIGHT,
    getCachedCoverGlowColor,
    loadCoverGlowColor,
  } from "../home/ambient-color.js";

  let { context, app } = $props();

  function t(key) {
    return globalThis.game?.i18n?.localize?.(key) ?? key;
  }

  function format(key, data) {
    return globalThis.game?.i18n?.format?.(key, data) ?? key;
  }

  let rootEl = $state(null);

  const initContext = untrack(() => context ?? {});
  const initInsp = initContext.initialInspection ?? {
    count: 0,
    skipped: 0,
    dc: { mode: "keep" },
    skills: { mode: "keep" },
  };

  let scope = $state(initContext.initialScope ?? "section");
  let familyId = $state(initContext.initialFamilyId ?? "");
  let inspection = $state(initInsp);
  let dcMode = $state(
    ["set", "auto"].includes(initInsp.dc?.mode) ? initInsp.dc.mode : "keep",
  );
  let dcValue = $state(initInsp.dc?.mode === "set" ? initInsp.dc.value : 15);
  let skillsMode = $state(
    ["set", "auto"].includes(initInsp.skills?.mode) ? initInsp.skills.mode : "keep",
  );
  const selectedSkills = new SvelteSet(
    initInsp.skills?.mode === "set" ? (initInsp.skills.values ?? []) : [],
  );

  let asyncGlow = $state({ src: "", color: null });
  const cachedGlow = $derived(getCachedCoverGlowColor(context?.sectionImg));

  $effect(() => {
    const src = context?.sectionImg;
    if (!src || cachedGlow) return;
    let cancelled = false;
    loadCoverGlowColor(src).then((color) => {
      if (!cancelled) asyncGlow = { src, color };
    });
    return () => {
      cancelled = true;
    };
  });

  const activeGlowColor = $derived(
    cachedGlow ?? (asyncGlow.src === context?.sectionImg ? asyncGlow.color : null),
  );

  const ambientStyle = $derived.by(() => {
    const isLight = Boolean(
      rootEl?.closest?.('[data-theme="parchment"], .theme-light'),
    );
    const fallback = isLight ? DEFAULT_GLOW_LIGHT : DEFAULT_GLOW_DARK;
    const rgb = activeGlowColor ?? fallback;
    const alpha = activeGlowColor ? (isLight ? 0.22 : 0.34) : fallback.a;
    return `--glow-r: ${Math.round(rgb.r)}; --glow-g: ${Math.round(rgb.g)}; --glow-b: ${Math.round(rgb.b)}; --glow-a: ${alpha};`;
  });

  const scopeOptions = $derived(
    (context?.scopes ?? []).map((item) => ({
      value: item.value,
      label: item.label,
    })),
  );

  const familyOptions = $derived(
    (context?.families ?? []).map((item) => ({
      value: item.id,
      label: item.name,
    })),
  );

  const dcOptions = $derived([
    {
      value: "keep",
      label: t(
        inspection?.dc?.mode === "mixed"
          ? "BESTIARY.BulkResearch.KeepMixed"
          : "BESTIARY.BulkResearch.Keep",
      ),
    },
    { value: "set", label: t("BESTIARY.BulkResearch.SetDc") },
    { value: "auto", label: t("BESTIARY.BulkResearch.AutoDc") },
  ]);

  const skillsOptions = $derived([
    {
      value: "keep",
      label: t(
        inspection?.skills?.mode === "mixed"
          ? "BESTIARY.BulkResearch.KeepMixed"
          : "BESTIARY.BulkResearch.Keep",
      ),
    },
    { value: "set", label: t("BESTIARY.BulkResearch.SetSkills") },
    { value: "auto", label: t("BESTIARY.BulkResearch.AutoSkills") },
  ]);

  const allSkills = $derived(context?.skills ?? []);
  const targetCount = $derived(inspection?.count ?? 0);
  const skippedCount = $derived(inspection?.skipped ?? 0);
  const saving = $derived(Boolean(context?.saving));
  const canApply = $derived(
    !saving && targetCount > 0 && (dcMode !== "keep" || skillsMode !== "keep"),
  );

  function syncFromScope(nextScope, nextFamilyId) {
    const nextInsp = app?.inspectScope?.(nextScope, nextFamilyId);
    if (!nextInsp) return;
    inspection = nextInsp;
    dcMode = ["set", "auto"].includes(nextInsp.dc?.mode) ? nextInsp.dc.mode : "keep";
    if (nextInsp.dc?.mode === "set") dcValue = nextInsp.dc.value;
    skillsMode = ["set", "auto"].includes(nextInsp.skills?.mode)
      ? nextInsp.skills.mode
      : "keep";
    selectedSkills.clear();
    if (nextInsp.skills?.mode === "set") {
      for (const value of nextInsp.skills.values ?? []) selectedSkills.add(value);
    }
  }

  function handleScopeChange(nextScope) {
    scope = nextScope;
    syncFromScope(nextScope, familyId);
  }

  function handleFamilyChange(nextFamilyId) {
    familyId = nextFamilyId;
    syncFromScope(scope, nextFamilyId);
  }

  function toggleSkill(skillValue) {
    if (selectedSkills.has(skillValue)) selectedSkills.delete(skillValue);
    else selectedSkills.add(skillValue);
  }

  function handleApply() {
    if (!canApply) return;
    app?.applySettings?.({
      scope,
      familyId,
      dcMode,
      dcValue,
      skillsMode,
      skills: [...selectedSkills],
    });
  }
</script>

<div bind:this={rootEl} class="bj-research-shell">
  <div class="bj-research-glow" style={ambientStyle} aria-hidden="true"></div>

  <header class="bj-research-header">
    <h1 class="bj-research-title">{t("BESTIARY.BulkResearch.Title")}</h1>
    <p class="bj-research-lead">{t("BESTIARY.BulkResearch.Hint")}</p>
  </header>

  <div class="bj-research-sections">
    <section class="bj-research-card is-scope">
      <div class="bj-research-field">
        <span class="bj-research-label">{t("BESTIARY.BulkResearch.Scope")}</span>
        <SortSelect
          bind:value={scope}
          options={scopeOptions}
          ariaLabel={t("BESTIARY.BulkResearch.Scope")}
          align="left"
          fullWidth
          disabled={saving}
          onChange={handleScopeChange}
        />
      </div>

      {#if scope === "family"}
        <div class="bj-research-field">
          <span class="bj-research-label">{t("BESTIARY.BulkResearch.Family")}</span>
          <SortSelect
            bind:value={familyId}
            options={familyOptions}
            ariaLabel={t("BESTIARY.BulkResearch.Family")}
            align="left"
            fullWidth
            disabled={saving}
            onChange={handleFamilyChange}
          />
        </div>
      {/if}
    </section>

    <section class="bj-research-card is-dc">
      <div class="bj-research-field">
        <span class="bj-research-label">{t("BESTIARY.BulkResearch.Dc")}</span>
        <SortSelect
          bind:value={dcMode}
          options={dcOptions}
          ariaLabel={t("BESTIARY.BulkResearch.Dc")}
          align="left"
          fullWidth
          disabled={saving}
        />
      </div>

      {#if dcMode === "set"}
        <label class="bj-research-field">
          <span class="bj-research-label">{t("BESTIARY.BulkResearch.Dc")}</span>
          <input
            bind:value={dcValue}
            type="number"
            name="dc"
            min="0"
            max="100"
            step="1"
            required
            disabled={saving}
            class="bj-research-dc-input"
          />
        </label>
      {/if}
    </section>

    <section class="bj-research-card is-skills">
      <div class="bj-research-field">
        <span class="bj-research-label">{t("BESTIARY.BulkResearch.Skills")}</span>
        <SortSelect
          bind:value={skillsMode}
          options={skillsOptions}
          ariaLabel={t("BESTIARY.BulkResearch.Skills")}
          align="left"
          fullWidth
          disabled={saving}
        />
      </div>

      {#if skillsMode === "set"}
        <fieldset class="bj-research-skills bestiary-scrollable" disabled={saving}>
          <legend class="bj-sr-only">{t("BESTIARY.BulkResearch.Skills")}</legend>
          {#each allSkills as skill (skill.value)}
            {@const checked = selectedSkills.has(skill.value)}
            <label class={["bj-research-skill-chip", { "is-selected": checked }]}>
              <input
                type="checkbox"
                {checked}
                onchange={() => toggleSkill(skill.value)}
              />
              <span>{skill.label}</span>
            </label>
          {/each}
        </fieldset>
      {/if}
    </section>
  </div>

  <footer class="bj-research-footer">
    <p class="bj-research-summary" role="status">
      {format("BESTIARY.BulkResearch.Summary", {
        count: targetCount,
        skipped: skippedCount,
      })}
    </p>

    <div class="bj-research-footer-actions">
      <button
        type="button"
        class="bj-research-secondary-btn"
        disabled={saving}
        onclick={() => app?.close?.()}
      >
        {t("BESTIARY.Cancel")}
      </button>

      <button
        type="button"
        class="bj-research-primary-btn"
        disabled={!canApply}
        onclick={handleApply}
      >
        {#if saving}
          <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
        {:else}
          <i class="fa-solid fa-check" aria-hidden="true"></i>
        {/if}
        <span>{t("BESTIARY.BulkResearch.Apply")}</span>
      </button>
    </div>
  </footer>
</div>

<style>
  .bj-research-shell {
    --bj-canvas-bg: #0b0d12;
    --bj-surface: #12151d;
    --bj-surface-2: #171b26;
    --bj-elevated: #222633;
    --bj-text: #f0ede6;
    --bj-text-2: #b4b9c5;
    --bj-muted: #8e8c87;
    --bj-hairline: rgb(242 236 224 / 9%);
    --bj-hairline-strong: rgb(242 236 224 / 16%);
    --bj-focus-border: rgb(242 236 224 / 38%);
    --bj-focus-ring: rgb(242 236 224 / 12%);
    --bj-control-bg: rgb(255 255 255 / 4%);
    --bj-control-hover: rgb(255 255 255 / 8%);
    --bj-accent: #e6e2d8;
    --bj-accent-ink: #12151d;
    --bj-chip-selected-bg: rgb(242 236 224 / 9%);
    --bj-chip-selected-border: rgb(242 236 224 / 28%);
    --bj-sort-height: 34px;

    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 100%;
    padding: 18px 22px 16px;
    gap: 14px;
    background: var(--bj-canvas-bg);
    color: var(--bj-text);
    font-family: var(--suite-font-body, "Bestiary Onest", system-ui, sans-serif);
    overflow: hidden;
  }

  :global([data-theme="parchment"]) .bj-research-shell,
  :global(.theme-light) .bj-research-shell {
    --bj-canvas-bg: #f4efe6;
    --bj-surface: #ece6da;
    --bj-surface-2: #e4ddd0;
    --bj-elevated: #faf7f1;
    --bj-text: #1c1915;
    --bj-text-2: #4b453d;
    --bj-muted: #665e53;
    --bj-hairline: rgb(28 25 21 / 10%);
    --bj-hairline-strong: rgb(28 25 21 / 18%);
    --bj-focus-border: rgb(28 25 21 / 38%);
    --bj-focus-ring: rgb(28 25 21 / 12%);
    --bj-control-bg: rgb(28 25 21 / 4%);
    --bj-control-hover: rgb(28 25 21 / 8%);
    --bj-accent: #1c1915;
    --bj-accent-ink: #f4efe6;
    --bj-chip-selected-bg: rgb(28 25 21 / 8%);
    --bj-chip-selected-border: rgb(28 25 21 / 28%);
  }

  .bj-research-glow {
    position: absolute;
    inset: 0 0 auto 0;
    height: 200px;
    z-index: 0;
    pointer-events: none;
    background: radial-gradient(
      68% 100% at 50% 0%,
      rgb(var(--glow-r, 168) var(--glow-g, 174) var(--glow-b, 190) / var(--glow-a, 0.11)),
      transparent 78%
    );
  }

  .bj-research-header,
  .bj-research-sections,
  .bj-research-footer {
    position: relative;
  }

  .bj-research-header {
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .bj-research-title {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 700;
    line-height: 1.15;
    letter-spacing: -0.02em;
    color: var(--bj-text);
  }

  .bj-research-lead {
    margin: 2px 0 0;
    font-size: 0.8125rem;
    line-height: 1.45;
    color: var(--bj-muted);
  }

  .bj-research-sections {
    z-index: 10;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .bj-research-card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
    overflow: visible;
  }

  .bj-research-card.is-scope {
    z-index: 30;
  }

  .bj-research-card.is-dc {
    z-index: 20;
  }

  .bj-research-card.is-skills {
    z-index: 10;
  }

  .bj-research-field {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
  }

  .bj-research-label {
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--bj-muted);
  }

  .bj-research-dc-input {
    width: 100%;
    height: 34px;
    padding: 0 11px;
    border-radius: 7px;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-text);
    font-size: 0.84375rem;
    font-weight: 600;
    outline: none;
    box-shadow: none;
    transition:
      border-color 140ms ease,
      background-color 140ms ease,
      box-shadow 140ms ease;
  }

  .bj-research-dc-input:focus,
  .bj-research-dc-input:focus-visible {
    outline: none;
    border-color: var(--bj-focus-border);
    background: var(--bj-surface-2);
    box-shadow: 0 0 0 2px var(--bj-focus-ring);
  }

  .bj-research-skills {
    margin: 0;
    padding: 2px 0 0;
    border: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
    gap: 6px;
    max-height: 210px;
    overflow-y: auto;
    scrollbar-width: thin;
  }

  .bj-research-skill-chip {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 7px 10px;
    border-radius: 8px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-control-bg);
    color: var(--bj-text-2);
    font-size: 0.78rem;
    font-weight: 500;
    cursor: pointer;
    transition:
      background-color 110ms ease,
      border-color 110ms ease,
      color 110ms ease;
  }

  .bj-research-skill-chip:hover {
    background: var(--bj-control-hover);
    color: var(--bj-text);
  }

  .bj-research-skill-chip.is-selected {
    background: var(--bj-chip-selected-bg);
    border-color: var(--bj-chip-selected-border);
    color: var(--bj-text);
    font-weight: 600;
  }

  .bj-research-skill-chip span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-research-footer {
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding-top: 12px;
    border-top: 1px solid var(--bj-hairline);
  }

  .bj-research-summary {
    margin: 0;
    font-size: 0.76rem;
    color: var(--bj-muted);
  }

  .bj-research-footer-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-left: auto;
  }

  .bj-research-secondary-btn,
  .bj-research-primary-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    height: 36px;
    padding: 0 15px;
    border-radius: 8px;
    font-size: 0.8125rem;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color 120ms ease,
      border-color 120ms ease,
      opacity 120ms ease,
      transform 80ms ease;
  }

  .bj-research-secondary-btn {
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-text);
  }

  .bj-research-secondary-btn:hover:not(:disabled) {
    background: var(--bj-control-hover);
  }

  .bj-research-primary-btn {
    border: 1px solid transparent;
    background: var(--bj-accent);
    color: var(--bj-accent-ink);
  }

  .bj-research-primary-btn:hover:not(:disabled) {
    opacity: 0.9;
  }

  .bj-research-secondary-btn:disabled,
  .bj-research-primary-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .bj-research-shell :is(button, input[type="checkbox"]):focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 2px;
  }

  .bj-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  @container bestiary-window (max-width: 480px) {
    .bj-research-shell {
      padding: 14px 14px 12px;
    }

    .bj-research-skills {
      grid-template-columns: minmax(0, 1fr);
    }

    .bj-research-footer-actions {
      width: 100%;
      justify-content: flex-end;
    }
  }
</style>
