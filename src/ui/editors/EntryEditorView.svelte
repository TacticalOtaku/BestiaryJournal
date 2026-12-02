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

  let rootEl = $state(null);
  let dcInputEl = $state(null);
  let dragging = false;

  const initContext = untrack(() => context ?? {});

  let familyId = $state(
    initContext.families?.find((fam) => fam.selected)?.id ?? "",
  );
  let imageSource = $state(initContext.imageSource ?? "portrait");
  let fit = $state(initContext.fit === "cover" ? "cover" : "contain");
  let focusX = $state(initContext.focusX ?? 50);
  let focusY = $state(initContext.focusY ?? 50);
  let dc = $state(initContext.dc ?? "");
  let hidden = $state(Boolean(initContext.hidden));
  let locked = $state(Boolean(initContext.locked));

  const selectedSkills = new SvelteSet(
    (initContext.skills ?? [])
      .filter((skill) => skill.selected)
      .map((skill) => skill.value),
  );
  const brokenImages = new SvelteSet();

  const activeSrc = $derived(
    imageSource === "token" && context?.tokenSrc
      ? context.tokenSrc
      : context?.portraitSrc || context?.preview?.src || "",
  );

  let asyncGlow = $state({ src: "", color: null });
  const cachedGlow = $derived(getCachedCoverGlowColor(activeSrc));

  $effect(() => {
    const src = activeSrc;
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
    cachedGlow ?? (asyncGlow.src === activeSrc ? asyncGlow.color : null),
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

  const familyOptions = $derived(
    (context?.families ?? []).map((fam) => ({
      value: fam.id,
      label: fam.name,
    })),
  );

  const allSkills = $derived(context?.skills ?? []);
  const saving = $derived(Boolean(context?.saving));

  function clampFocus(value) {
    return Math.max(0, Math.min(100, Math.round(value)));
  }

  function applyPointerFocus(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    focusX = clampFocus(((event.clientX - bounds.left) / bounds.width) * 100);
    focusY = clampFocus(((event.clientY - bounds.top) / bounds.height) * 100);
    fit = "cover";
  }

  function handleStagePointerDown(event) {
    dragging = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    applyPointerFocus(event);
  }

  function handleStagePointerMove(event) {
    if (!dragging) return;
    applyPointerFocus(event);
  }

  function handleStagePointerUp(event) {
    dragging = false;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
  }

  function handleStageKeydown(event) {
    const step = event.shiftKey ? 10 : 5;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusX = clampFocus(focusX - step);
      fit = "cover";
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focusX = clampFocus(focusX + step);
      fit = "cover";
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusY = clampFocus(focusY - step);
      fit = "cover";
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      focusY = clampFocus(focusY + step);
      fit = "cover";
    } else if (event.key === "Home") {
      event.preventDefault();
      focusX = 50;
      focusY = 50;
    }
  }

  function toggleSkill(skillValue) {
    if (selectedSkills.has(skillValue)) selectedSkills.delete(skillValue);
    else selectedSkills.add(skillValue);
  }

  function handleSuggestDc() {
    dc = context?.dcPlaceholder ?? "";
  }

  function handleSave() {
    if (saving) return;
    if (dc !== "" && dc !== null && dc !== undefined && dcInputEl && !dcInputEl.reportValidity()) {
      return;
    }
    app?.saveEntry?.({
      familyId,
      imageSource,
      fit,
      focusX,
      focusY,
      dc,
      skills: [...selectedSkills],
      hidden,
      locked,
    });
  }
</script>

<div bind:this={rootEl} class="bj-entry-shell">
  <div class="bj-entry-glow" style={ambientStyle} aria-hidden="true"></div>

  {#if context?.error}
    <div class="bj-entry-error">
      <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
      <h2>{t("BESTIARY.Entry.Missing")}</h2>
    </div>
  {:else}
    <header class="bj-entry-header">
      <h1 class="bj-entry-title">{context?.name}</h1>
      <p class="bj-entry-subtitle">{t("BESTIARY.Entry.Title")}</p>
    </header>

    <div class="bj-entry-grid">
      <div class="bj-entry-frame-col">
        <div
          class="bj-entry-stage"
          role="slider"
          aria-label={t("BESTIARY.Entry.FocusHint")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={focusX}
          aria-valuetext={`${focusX}% ${focusY}%`}
          data-tooltip={t("BESTIARY.Entry.FocusHint")}
          tabindex="0"
          onpointerdown={handleStagePointerDown}
          onpointermove={handleStagePointerMove}
          onpointerup={handleStagePointerUp}
          onpointercancel={() => (dragging = false)}
          onkeydown={handleStageKeydown}
        >
          {#if activeSrc && !brokenImages.has(activeSrc)}
            <img
              src={activeSrc}
              alt={context?.name ?? ""}
              style={`object-fit: ${fit}; object-position: ${focusX}% ${focusY}%;`}
              draggable="false"
              onerror={() => brokenImages.add(activeSrc)}
            />
          {:else}
            <div class="bj-entry-stage-fallback">
              <i class="fa-solid fa-dragon" aria-hidden="true"></i>
            </div>
          {/if}

          <span
            class={["bj-entry-focus-dot", { "is-active": fit === "cover" }]}
            style={`left: ${focusX}%; top: ${focusY}%;`}
            aria-hidden="true"
          ></span>
        </div>

        <div class="bj-entry-frame-controls">
          <div class="bj-entry-segmented" role="group" aria-label={t("BESTIARY.Entry.Portrait")}>
            <button
              type="button"
              class={["bj-entry-seg-btn", { "is-active": imageSource === "portrait" }]}
              aria-pressed={imageSource === "portrait" ? "true" : "false"}
              onclick={() => (imageSource = "portrait")}
            >
              <i class="fa-solid fa-image" aria-hidden="true"></i>
              <span>{t("BESTIARY.Entry.Portrait")}</span>
            </button>
            <button
              type="button"
              class={["bj-entry-seg-btn", { "is-active": imageSource === "token" }]}
              aria-pressed={imageSource === "token" ? "true" : "false"}
              disabled={!context?.hasToken}
              data-tooltip={!context?.hasToken ? t("BESTIARY.Entry.NoToken") : undefined}
              onclick={() => (imageSource = "token")}
            >
              <i class="fa-solid fa-chess-pawn" aria-hidden="true"></i>
              <span>{t("BESTIARY.Entry.Token")}</span>
            </button>
          </div>

          <div class="bj-entry-segmented" role="group" aria-label={t("BESTIARY.Entry.FitCover")}>
            <button
              type="button"
              class={["bj-entry-seg-btn", { "is-active": fit === "contain" }]}
              aria-pressed={fit === "contain" ? "true" : "false"}
              onclick={() => (fit = "contain")}
            >
              <i class="fa-solid fa-compress" aria-hidden="true"></i>
              <span>{t("BESTIARY.Entry.FitContain")}</span>
            </button>
            <button
              type="button"
              class={["bj-entry-seg-btn", { "is-active": fit === "cover" }]}
              aria-pressed={fit === "cover" ? "true" : "false"}
              onclick={() => (fit = "cover")}
            >
              <i class="fa-solid fa-crop-simple" aria-hidden="true"></i>
              <span>{t("BESTIARY.Entry.FitCover")}</span>
            </button>
          </div>

          <button
            type="button"
            class="bj-entry-secondary-btn is-full"
            onclick={() => {
              focusX = 50;
              focusY = 50;
            }}
          >
            <i class="fa-solid fa-crosshairs" aria-hidden="true"></i>
            <span>{t("BESTIARY.Entry.CenterFocus")}</span>
          </button>

          <p class="bj-entry-hint">{t("BESTIARY.Entry.FitHint")}</p>
        </div>
      </div>

      <div class="bj-entry-fields-col">
        <section class="bj-entry-card is-family">
          <div class="bj-entry-field">
            <span class="bj-entry-label">{t("BESTIARY.Families.Title")}</span>
            <SortSelect
              bind:value={familyId}
              options={familyOptions}
              ariaLabel={t("BESTIARY.Families.Title")}
              align="left"
              fullWidth
              disabled={saving}
            />
          </div>
        </section>

        <section class="bj-entry-card">
          <div class="bj-entry-field">
            <span class="bj-entry-label">{t("BESTIARY.Research.Dc")}</span>
            <div class="bj-entry-dc-row">
              <input
                bind:this={dcInputEl}
                bind:value={dc}
                type="number"
                name="dc"
                min="0"
                max="100"
                step="1"
                disabled={saving}
                placeholder={String(context?.dcPlaceholder ?? "")}
                class="bj-entry-dc-input"
              />
              <button
                type="button"
                class="bj-entry-secondary-btn"
                disabled={saving}
                onclick={handleSuggestDc}
              >
                <i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i>
                <span>{t("BESTIARY.Research.SuggestDc")}</span>
              </button>
            </div>
            <p class="bj-entry-hint">{t("BESTIARY.Research.DcHint")}</p>
          </div>

          <div class="bj-entry-divider"></div>

          <fieldset class="bj-entry-skills-wrap" disabled={saving}>
            <legend class="bj-entry-label">{t("BESTIARY.Research.Skills")}</legend>
            <div class="bj-entry-skill-grid bestiary-scrollable">
              {#each allSkills as skill (skill.value)}
                {@const checked = selectedSkills.has(skill.value)}
                <label class={["bj-entry-skill-chip", { "is-selected": checked }]}>
                  <input
                    type="checkbox"
                    {checked}
                    onchange={() => toggleSkill(skill.value)}
                  />
                  <span>{skill.label}</span>
                </label>
              {/each}
            </div>
            <p class="bj-entry-hint">
              {`${t("BESTIARY.Research.SkillsHint")} ${context?.autoSkillLabel ?? ""}`}
            </p>
          </fieldset>
        </section>

        <section class="bj-entry-card is-toggles">
          <label class="bj-entry-toggle-row">
            <input type="checkbox" bind:checked={hidden} disabled={saving} />
            <span class="bj-entry-toggle-copy">
              <span class="bj-entry-toggle-title">
                <i class="fa-solid fa-eye-slash" aria-hidden="true"></i>
                <span>{t("BESTIARY.HiddenFromPlayers")}</span>
              </span>
            </span>
          </label>

          <label class="bj-entry-toggle-row">
            <input type="checkbox" bind:checked={locked} disabled={saving} />
            <span class="bj-entry-toggle-copy">
              <span class="bj-entry-toggle-title">
                <i class="fa-solid fa-lock" aria-hidden="true"></i>
                <span>{t("BESTIARY.Lock.Field")}</span>
              </span>
              <span class="bj-entry-hint">{t("BESTIARY.Lock.Hint")}</span>
            </span>
          </label>
        </section>
      </div>
    </div>

    <footer class="bj-entry-footer">
      <button
        type="button"
        class="bj-entry-secondary-btn"
        disabled={saving}
        onclick={() => app?.close?.()}
      >
        {t("BESTIARY.Cancel")}
      </button>

      <button
        type="button"
        class="bj-entry-primary-btn"
        disabled={saving}
        onclick={handleSave}
      >
        {#if saving}
          <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
        {:else}
          <i class="fa-solid fa-check" aria-hidden="true"></i>
        {/if}
        <span>{t("BESTIARY.Save")}</span>
      </button>
    </footer>
  {/if}
</div>

<style>
  .bj-entry-shell {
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

  :global([data-theme="parchment"]) .bj-entry-shell,
  :global(.theme-light) .bj-entry-shell {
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

  .bj-entry-glow {
    position: absolute;
    inset: 0 0 auto 0;
    height: 220px;
    z-index: 0;
    pointer-events: none;
    background: radial-gradient(
      68% 100% at 50% 0%,
      rgb(var(--glow-r, 168) var(--glow-g, 174) var(--glow-b, 190) / var(--glow-a, 0.11)),
      transparent 78%
    );
  }

  .bj-entry-header,
  .bj-entry-grid,
  .bj-entry-footer,
  .bj-entry-error {
    position: relative;
  }

  .bj-entry-header {
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .bj-entry-title {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 700;
    line-height: 1.15;
    letter-spacing: -0.02em;
    color: var(--bj-text);
  }

  .bj-entry-subtitle {
    margin: 0;
    font-size: 0.8125rem;
    color: var(--bj-muted);
  }

  .bj-entry-error {
    z-index: 2;
    min-height: 200px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    color: var(--bj-muted);
  }

  .bj-entry-grid {
    z-index: 10;
    display: grid;
    grid-template-columns: 248px minmax(0, 1fr);
    gap: 14px;
    align-items: start;
  }

  .bj-entry-frame-col {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    border-radius: 12px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
  }

  .bj-entry-stage {
    position: relative;
    width: 100%;
    aspect-ratio: 4 / 3;
    border-radius: 9px;
    overflow: hidden;
    background: var(--bj-surface-2);
    border: 1px solid var(--bj-hairline-strong);
    cursor: crosshair;
    user-select: none;
    touch-action: none;
  }

  .bj-entry-stage img {
    width: 100%;
    height: 100%;
    display: block;
    pointer-events: none;
  }

  .bj-entry-stage-fallback {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--bj-muted);
    font-size: 2rem;
  }

  .bj-entry-focus-dot {
    position: absolute;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 2px solid #f0ede6;
    background: rgb(11 13 18 / 55%);
    box-shadow: 0 0 0 1px rgb(0 0 0 / 60%), 0 2px 8px rgb(0 0 0 / 50%);
    transform: translate(-50%, -50%) scale(0.8);
    opacity: 0;
    pointer-events: none;
    transition: opacity 120ms ease, transform 120ms ease;
  }

  .bj-entry-focus-dot.is-active {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }

  .bj-entry-frame-controls {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .bj-entry-segmented {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 3px;
    padding: 3px;
    border-radius: 8px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface-2);
  }

  .bj-entry-seg-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 28px;
    padding: 0 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--bj-muted);
    font-size: 0.72rem;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color 110ms ease,
      color 110ms ease;
  }

  .bj-entry-seg-btn:hover:not(:disabled) {
    color: var(--bj-text);
  }

  .bj-entry-seg-btn.is-active {
    background: var(--bj-accent);
    color: var(--bj-accent-ink);
    font-weight: 600;
  }

  .bj-entry-seg-btn:disabled {
    opacity: 0.38;
    cursor: not-allowed;
  }

  .bj-entry-fields-col {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
  }

  .bj-entry-card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
  }

  .bj-entry-card.is-family {
    z-index: 30;
    overflow: visible;
  }

  .bj-entry-card.is-toggles {
    gap: 6px;
  }

  .bj-entry-field {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
  }

  .bj-entry-label {
    padding: 0;
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--bj-muted);
  }

  .bj-entry-dc-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .bj-entry-dc-row .bj-entry-secondary-btn {
    flex: 0 0 auto;
    width: auto;
    min-width: max-content;
  }

  .bj-entry-dc-input {
    flex: 1 1 auto;
    min-width: 0;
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

  .bj-entry-dc-input:focus,
  .bj-entry-dc-input:focus-visible {
    outline: none;
    border-color: var(--bj-focus-border);
    background: var(--bj-surface-2);
    box-shadow: 0 0 0 2px var(--bj-focus-ring);
  }

  .bj-entry-dc-input::placeholder {
    color: var(--bj-muted);
    font-weight: 400;
  }

  .bj-entry-divider {
    height: 1px;
    background: var(--bj-hairline);
  }

  .bj-entry-skills-wrap {
    margin: 0;
    padding: 0;
    border: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .bj-entry-skill-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
    gap: 5px;
    max-height: 168px;
    overflow-y: auto;
    padding-right: 2px;
    scrollbar-width: thin;
  }

  .bj-entry-skill-chip {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    padding: 6px 9px;
    border-radius: 7px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-control-bg);
    color: var(--bj-text-2);
    font-size: 0.76rem;
    font-weight: 500;
    cursor: pointer;
    transition:
      background-color 110ms ease,
      border-color 110ms ease,
      color 110ms ease;
  }

  .bj-entry-skill-chip:hover {
    background: var(--bj-control-hover);
    color: var(--bj-text);
  }

  .bj-entry-skill-chip.is-selected {
    background: var(--bj-chip-selected-bg);
    border-color: var(--bj-chip-selected-border);
    color: var(--bj-text);
    font-weight: 600;
  }

  .bj-entry-skill-chip span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-entry-toggle-row {
    display: flex;
    align-items: flex-start;
    gap: 9px;
    padding: 6px 8px;
    border-radius: 8px;
    cursor: pointer;
    transition: background-color 110ms ease;
  }

  .bj-entry-toggle-row:hover {
    background: var(--bj-control-bg);
  }

  .bj-entry-toggle-row input[type="checkbox"] {
    flex: 0 0 auto;
    margin-top: 2px;
  }

  .bj-entry-toggle-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .bj-entry-toggle-title {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--bj-text);
  }

  .bj-entry-toggle-title i {
    font-size: 0.75rem;
    color: var(--bj-muted);
  }

  .bj-entry-hint {
    margin: 0;
    font-size: 0.72rem;
    line-height: 1.38;
    color: var(--bj-muted);
  }

  .bj-entry-footer {
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding-top: 12px;
    border-top: 1px solid var(--bj-hairline);
  }

  .bj-entry-secondary-btn,
  .bj-entry-primary-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    width: auto;
    height: 34px;
    padding: 0 14px;
    border-radius: 7px;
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

  .bj-entry-secondary-btn.is-full {
    width: 100%;
    height: 30px;
    font-size: 0.75rem;
  }

  .bj-entry-secondary-btn {
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-text);
  }

  .bj-entry-secondary-btn:hover:not(:disabled) {
    background: var(--bj-control-hover);
  }

  .bj-entry-primary-btn {
    border: 1px solid transparent;
    background: var(--bj-accent);
    color: var(--bj-accent-ink);
  }

  .bj-entry-primary-btn:hover:not(:disabled) {
    opacity: 0.9;
  }

  .bj-entry-secondary-btn:disabled,
  .bj-entry-primary-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .bj-entry-shell :is(button, input[type="checkbox"], [tabindex]):focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 2px;
  }

  @container bestiary-window (max-width: 600px) {
    .bj-entry-shell {
      padding: 14px 14px 12px;
    }

    .bj-entry-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
