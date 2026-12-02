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
  let searchInputEl = $state(null);

  let query = $state("");
  let crMin = $state("");
  let crMax = $state("");

  const selectedUuids = new SvelteSet();
  const brokenImages = new SvelteSet();

  let sourceValue = $derived(context?.sourceId ?? "world");
  let familyValue = $derived(
    context?.families?.find((family) => family.selected)?.id ?? "",
  );
  let copyToWorld = $derived(Boolean(context?.copyToWorld));

  let glowColor = $state(null);

  $effect(() => {
    const src = context?.sectionImg;
    if (!src) {
      glowColor = null;
      return;
    }
    const cached = getCachedCoverGlowColor(src);
    if (cached) {
      glowColor = cached;
      return;
    }
    let cancelled = false;
    loadCoverGlowColor(src).then((color) => {
      if (!cancelled) glowColor = color;
    });
    return () => {
      cancelled = true;
    };
  });

  const ambientStyle = $derived.by(() => {
    const isLight = Boolean(
      rootEl?.closest?.('[data-theme="parchment"], .theme-light'),
    );
    const fallback = isLight ? DEFAULT_GLOW_LIGHT : DEFAULT_GLOW_DARK;
    const rgb = glowColor ?? fallback;
    const alpha = glowColor ? (isLight ? 0.22 : 0.34) : fallback.a;
    return `--glow-r: ${Math.round(rgb.r)}; --glow-g: ${Math.round(rgb.g)}; --glow-b: ${Math.round(rgb.b)}; --glow-a: ${alpha};`;
  });

  const sourceOptions = $derived(
    (context?.sources ?? []).map((src) => ({
      value: src.id,
      label: src.label,
    })),
  );

  const familyOptions = $derived(
    (context?.families ?? []).map((fam) => ({
      value: fam.id,
      label: fam.name,
    })),
  );

  function parseCrBound(raw, fallback) {
    if (raw === "" || raw === null || raw === undefined) return fallback;
    const num = Number(raw);
    return Number.isFinite(num) ? num : fallback;
  }

  const parsedCrMin = $derived(parseCrBound(crMin, -Infinity));
  const parsedCrMax = $derived(parseCrBound(crMax, Infinity));
  const crFilterActive = $derived(
    parsedCrMin !== -Infinity || parsedCrMax !== Infinity,
  );
  const normalizedQuery = $derived(query.trim().toLocaleLowerCase());
  const hasActiveFilters = $derived(
    Boolean(normalizedQuery) || crFilterActive,
  );

  const entries = $derived(context?.entries ?? []);

  const filteredEntries = $derived.by(() => {
    return entries.filter((entry) => {
      if (normalizedQuery) {
        const text =
          entry.searchText ??
          `${entry.name ?? ""} ${entry.typeKey ?? ""} ${entry.folder ?? ""}`.toLocaleLowerCase();
        if (!text.includes(normalizedQuery)) return false;
      }
      if (crFilterActive) {
        const cr = Number(entry.cr);
        if (!Number.isFinite(cr) || cr < parsedCrMin || cr > parsedCrMax) {
          return false;
        }
      }
      return true;
    });
  });

  const selectableVisible = $derived(
    filteredEntries.filter((entry) => !entry.alreadyAdded),
  );
  const selectedCount = $derived(selectedUuids.size);
  const isImporting = $derived(Boolean(context?.importing));

  function handleSourceChange(nextSource) {
    untrack(() => selectedUuids.clear());
    app?.setSource?.(nextSource);
  }

  function handleFamilyChange(nextFamily) {
    app?.setFamily?.(nextFamily);
  }

  function handleCopyToggle(event) {
    const next = Boolean(event.currentTarget.checked);
    copyToWorld = next;
    app?.setCopyToWorld?.(next);
  }

  function toggleEntry(uuid, disabled) {
    if (disabled) return;
    if (selectedUuids.has(uuid)) selectedUuids.delete(uuid);
    else selectedUuids.add(uuid);
  }

  function selectAllVisible() {
    for (const entry of selectableVisible) {
      selectedUuids.add(entry.uuid);
    }
  }

  function clearAllSelected() {
    selectedUuids.clear();
  }

  function resetFilters() {
    query = "";
    crMin = "";
    crMax = "";
    searchInputEl?.focus();
  }

  function clearSearch() {
    query = "";
    searchInputEl?.focus();
  }

  function handleSubmit() {
    if (!selectedCount || isImporting) return;
    app?.importUuids?.([...selectedUuids]);
  }

  function isTopmostBestiaryWindow(appEl) {
    if (!appEl) return true;
    const windows = [...document.querySelectorAll(".bestiary-app:not(.minimized)")];
    if (windows.length <= 1) return true;
    const myZ = Number(getComputedStyle(appEl).zIndex) || 0;
    return windows.every((win) => win === appEl || (Number(getComputedStyle(win).zIndex) || 0) <= myZ);
  }

  function handleWindowKeydown(event) {
    if (event.key === "Escape" && document.activeElement === searchInputEl && query) {
      event.preventDefault();
      event.stopPropagation();
      query = "";
      return;
    }

    const isSlash =
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !event.shiftKey &&
      (event.key === "/" || event.code === "Slash" || event.code === "NumpadDivide");
    if (!isSlash) return;

    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || target.matches("input, textarea, select, [contenteditable]"))
    ) {
      return;
    }

    const appEl = rootEl?.closest?.(".bestiary-app");
    if (!isTopmostBestiaryWindow(appEl)) return;

    event.preventDefault();
    event.stopPropagation();
    searchInputEl?.focus();
  }
</script>

<svelte:window onkeydowncapture={handleWindowKeydown} />

<div bind:this={rootEl} class="bj-bulk-shell">
  <div class="bj-bulk-glow" style={ambientStyle} aria-hidden="true"></div>

  <header class="bj-bulk-header">
    <h1 class="bj-bulk-title">{t("BESTIARY.Import.Title")}</h1>
    <p class="bj-bulk-lead">{t("BESTIARY.Import.Lead")}</p>
  </header>

  <section class="bj-bulk-controls" aria-label={t("BESTIARY.Filters")}>
    <div class="bj-bulk-selects">
      <div class="bj-bulk-field">
        <span class="bj-bulk-label">{t("BESTIARY.Import.Source")}</span>
        <SortSelect
          bind:value={sourceValue}
          options={sourceOptions}
          ariaLabel={t("BESTIARY.Import.Source")}
          align="left"
          fullWidth
          disabled={isImporting}
          onChange={handleSourceChange}
        />
      </div>

      <div class="bj-bulk-field">
        <span class="bj-bulk-label">{t("BESTIARY.Families.Title")}</span>
        <SortSelect
          bind:value={familyValue}
          options={familyOptions}
          ariaLabel={t("BESTIARY.Families.Title")}
          align="left"
          fullWidth
          disabled={isImporting}
          onChange={handleFamilyChange}
        />
      </div>
    </div>

    <div class="bj-bulk-filter-row">
      <label class="bj-bulk-search">
        <i class="fa-solid fa-magnifying-glass bj-bulk-search-icon" aria-hidden="true"></i>
        <span class="bj-sr-only">{t("BESTIARY.Import.Search")}</span>
        <input
          bind:this={searchInputEl}
          bind:value={query}
          type="text"
          role="searchbox"
          inputmode="search"
          autocomplete="off"
          spellcheck="false"
          class="bj-bulk-search-input"
          placeholder={t("BESTIARY.Import.Search")}
        />
        {#if query}
          <button
            type="button"
            class="bj-bulk-search-clear"
            aria-label={t("BESTIARY.ClearSearch")}
            onclick={clearSearch}
          >
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        {:else}
          <kbd class="bj-bulk-kbd" aria-hidden="true">/</kbd>
        {/if}
      </label>

      <div class="bj-bulk-cr-group">
        <span class="bj-bulk-cr-tag">{t("BESTIARY.CRShort")}</span>
        <label class="bj-bulk-cr-field">
          <span class="bj-bulk-cr-bound">{t("BESTIARY.From")}</span>
          <input
            bind:value={crMin}
            type="number"
            min="0"
            step="0.125"
            placeholder="0"
            class="bj-bulk-cr-input"
          />
        </label>
        <span class="bj-bulk-cr-dash" aria-hidden="true">—</span>
        <label class="bj-bulk-cr-field">
          <span class="bj-bulk-cr-bound">{t("BESTIARY.To")}</span>
          <input
            bind:value={crMax}
            type="number"
            min="0"
            step="0.125"
            placeholder="30"
            class="bj-bulk-cr-input"
          />
        </label>
      </div>
    </div>

    {#if context?.isCompendium}
      <label class="bj-bulk-copy">
        <input
          type="checkbox"
          checked={copyToWorld}
          disabled={isImporting}
          onchange={handleCopyToggle}
        />
        <span class="bj-bulk-copy-body">
          <span class="bj-bulk-copy-title">{t("BESTIARY.Import.CopyToWorld")}</span>
          <span class="bj-bulk-copy-hint">{t("BESTIARY.Import.CopyToWorldHint")}</span>
        </span>
      </label>
    {/if}
  </section>

  <div class="bj-bulk-bar">
    <div class="bj-bulk-counts">
      <span class="bj-bulk-count-item">
        <strong>{filteredEntries.length}</strong>
        <span>{t("BESTIARY.Import.Shown")}</span>
      </span>
      <span class="bj-bulk-count-dot" aria-hidden="true">·</span>
      <span class={["bj-bulk-count-item", { "has-selection": selectedCount > 0 }]}>
        <strong>{selectedCount}</strong>
        <span>{t("BESTIARY.Import.Selected")}</span>
      </span>
    </div>

    <div class="bj-bulk-actions">
      {#if hasActiveFilters}
        <button type="button" class="bj-bulk-pill-btn" onclick={resetFilters}>
          <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
          <span>{t("BESTIARY.Reset")}</span>
        </button>
      {/if}
      <button
        type="button"
        class="bj-bulk-pill-btn"
        disabled={Boolean(context?.loading) || selectableVisible.length === 0}
        onclick={selectAllVisible}
      >
        <span>{t("BESTIARY.SelectAll")}</span>
      </button>
      <button
        type="button"
        class="bj-bulk-pill-btn"
        disabled={selectedCount === 0}
        onclick={clearAllSelected}
      >
        <span>{t("BESTIARY.ClearAll")}</span>
      </button>
    </div>
  </div>

  <div class="bj-bulk-list bestiary-scrollable">
    {#if context?.loading}
      <div class="bj-bulk-state" role="status" aria-live="polite">
        <i class="fa-solid fa-spinner fa-spin bj-bulk-state-icon" aria-hidden="true"></i>
        <h2>{t("BESTIARY.Import.Loading")}</h2>
      </div>
    {:else if entries.length === 0}
      <div class="bj-bulk-state">
        <i class="fa-solid fa-inbox bj-bulk-state-icon" aria-hidden="true"></i>
        <h2>{t("BESTIARY.Import.Empty")}</h2>
      </div>
    {:else if filteredEntries.length === 0}
      <div class="bj-bulk-state">
        <i class="fa-solid fa-magnifying-glass bj-bulk-state-icon" aria-hidden="true"></i>
        <h2>{t("BESTIARY.NoMatchingCreatures")}</h2>
        <p>{t("BESTIARY.Home.NoMatchingHint")}</p>
        <button type="button" class="bj-bulk-secondary-btn" onclick={resetFilters}>
          {t("BESTIARY.Reset")}
        </button>
      </div>
    {:else}
      <div class="bj-bulk-rows" role="list">
        {#each filteredEntries as entry (entry.uuid)}
          {@const selected = selectedUuids.has(entry.uuid)}
          {@const disabled = Boolean(entry.alreadyAdded)}
          {@const broken = brokenImages.has(entry.uuid)}
          <label
            role="listitem"
            class={["bj-bulk-row", { "is-selected": selected, "is-present": disabled }]}
          >
            <input
              type="checkbox"
              checked={selected}
              {disabled}
              onchange={() => toggleEntry(entry.uuid, disabled)}
            />

            <div class="bj-bulk-avatar">
              {#if entry.img && !broken}
                <img
                  src={entry.img}
                  alt=""
                  loading="lazy"
                  onerror={() => brokenImages.add(entry.uuid)}
                />
              {:else}
                <i class="fa-solid fa-dragon" aria-hidden="true"></i>
              {/if}
            </div>

            <div class="bj-bulk-row-info">
              <span class="bj-bulk-row-name">{entry.name}</span>
              {#if entry.folder}
                <span class="bj-bulk-row-meta">{entry.folder}</span>
              {/if}
            </div>

            <div class="bj-bulk-row-tags">
              {#if entry.alreadyAdded}
                <span class="bj-bulk-present-badge">{t("BESTIARY.Import.AlreadyAdded")}</span>
              {/if}
              <span class="bj-bulk-cr-pill">{`${t("BESTIARY.CRShort")} ${entry.crLabel ?? "—"}`}</span>
            </div>
          </label>
        {/each}
      </div>
    {/if}
  </div>

  <footer class="bj-bulk-footer">
    <button
      type="button"
      class="bj-bulk-secondary-btn"
      disabled={isImporting}
      onclick={() => app?.close?.()}
    >
      {t("BESTIARY.Cancel")}
    </button>

    <button
      type="button"
      class="bj-bulk-primary-btn"
      disabled={selectedCount === 0 || isImporting}
      onclick={handleSubmit}
    >
      {#if isImporting}
        <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
      {:else}
        <i class="fa-solid fa-plus" aria-hidden="true"></i>
      {/if}
      <span>
        {selectedCount > 0
          ? `${t("BESTIARY.Import.Confirm")} (${selectedCount})`
          : t("BESTIARY.Import.Confirm")}
      </span>
    </button>
  </footer>
</div>

<style>
  .bj-bulk-shell {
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
    --bj-row-selected-bg: rgb(242 236 224 / 7%);
    --bj-row-selected-border: rgb(242 236 224 / 24%);
    --bj-sort-height: 34px;

    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    padding: 18px 22px 16px;
    gap: 14px;
    background: var(--bj-canvas-bg);
    color: var(--bj-text);
    font-family: var(--suite-font-body, "Bestiary Onest", system-ui, sans-serif);
    overflow: hidden;
  }

  :global([data-theme="parchment"]) .bj-bulk-shell,
  :global(.theme-light) .bj-bulk-shell {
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
    --bj-row-selected-bg: rgb(28 25 21 / 6%);
    --bj-row-selected-border: rgb(28 25 21 / 24%);
  }

  .bj-bulk-glow {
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

  .bj-bulk-header,
  .bj-bulk-controls,
  .bj-bulk-bar,
  .bj-bulk-list,
  .bj-bulk-footer {
    position: relative;
  }

  .bj-bulk-header {
    z-index: 2;
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .bj-bulk-title {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 700;
    line-height: 1.15;
    letter-spacing: -0.02em;
    color: var(--bj-text);
  }

  .bj-bulk-lead {
    margin: 2px 0 0;
    font-size: 0.8125rem;
    line-height: 1.4;
    color: var(--bj-muted);
  }

  .bj-bulk-controls {
    z-index: 30;
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
    overflow: visible;
  }

  .bj-bulk-selects {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .bj-bulk-field {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
  }

  .bj-bulk-label {
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--bj-muted);
  }

  .bj-bulk-filter-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .bj-bulk-search {
    position: relative;
    flex: 1 1 240px;
    min-width: 0;
    display: flex;
    align-items: center;
    height: 34px;
    padding: 0 10px;
    gap: 8px;
    border-radius: 8px;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    transition:
      border-color 140ms ease,
      background-color 140ms ease,
      box-shadow 140ms ease;
  }

  .bj-bulk-search:focus-within {
    border-color: var(--bj-focus-border);
    background: var(--bj-surface-2);
    box-shadow: 0 0 0 2px var(--bj-focus-ring);
  }

  .bj-bulk-search-icon {
    flex: 0 0 auto;
    font-size: 0.75rem;
    color: var(--bj-muted);
  }

  .bj-bulk-search-input {
    flex: 1 1 auto;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--bj-text);
    font-size: 0.8125rem;
    outline: none;
    box-shadow: none;
  }

  .bj-bulk-search-input:focus,
  .bj-bulk-search-input:focus-visible {
    outline: none;
    box-shadow: none;
  }

  .bj-bulk-search-input::placeholder {
    color: var(--bj-muted);
  }

  .bj-bulk-search-input::-webkit-search-cancel-button {
    display: none;
    -webkit-appearance: none;
    appearance: none;
  }

  .bj-bulk-kbd {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 4px;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    font-family: inherit;
    font-size: 0.6875rem;
    font-weight: 500;
    color: var(--bj-muted);
  }

  .bj-bulk-search-clear {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--bj-muted);
    cursor: pointer;
  }

  .bj-bulk-search-clear:hover {
    color: var(--bj-text);
    background: var(--bj-control-hover);
  }

  .bj-bulk-cr-group {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 10px;
    border-radius: 8px;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
  }

  .bj-bulk-cr-tag {
    font-size: 0.6875rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--bj-muted);
    padding-right: 2px;
  }

  .bj-bulk-cr-field {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .bj-bulk-cr-bound {
    font-size: 0.72rem;
    color: var(--bj-muted);
  }

  .bj-bulk-cr-input {
    width: 56px;
    height: 24px;
    padding: 0 6px;
    border: 1px solid var(--bj-hairline);
    border-radius: 5px;
    background: var(--bj-canvas-bg);
    color: var(--bj-text);
    font-size: 0.78rem;
    text-align: center;
  }

  .bj-bulk-cr-input:focus,
  .bj-bulk-cr-input:focus-visible {
    outline: none;
    box-shadow: none;
    border-color: var(--bj-focus-border);
  }

  .bj-bulk-cr-dash {
    color: var(--bj-muted);
    font-size: 0.75rem;
  }

  .bj-bulk-copy {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 9px 11px;
    border-radius: 8px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface-2);
    cursor: pointer;
    transition: border-color 120ms ease;
  }

  .bj-bulk-copy:hover {
    border-color: var(--bj-hairline-strong);
  }

  .bj-bulk-copy input[type="checkbox"] {
    flex: 0 0 auto;
    margin-top: 2px;
  }

  .bj-bulk-copy-body {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .bj-bulk-copy-title {
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--bj-text);
  }

  .bj-bulk-copy-hint {
    font-size: 0.74rem;
    line-height: 1.35;
    color: var(--bj-muted);
  }

  .bj-bulk-bar {
    z-index: 2;
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    padding: 0 2px;
  }

  .bj-bulk-counts {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 0.78rem;
    color: var(--bj-muted);
  }

  .bj-bulk-count-item strong {
    font-weight: 600;
    color: var(--bj-text);
  }

  .bj-bulk-count-item.has-selection {
    color: var(--bj-text);
  }

  .bj-bulk-count-dot {
    opacity: 0.5;
  }

  .bj-bulk-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .bj-bulk-pill-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 11px;
    border-radius: 7px;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-text);
    font-size: 0.75rem;
    font-weight: 500;
    cursor: pointer;
    transition:
      background-color 120ms ease,
      border-color 120ms ease,
      opacity 120ms ease;
  }

  .bj-bulk-pill-btn:hover:not(:disabled) {
    background: var(--bj-control-hover);
  }

  .bj-bulk-pill-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .bj-bulk-list {
    z-index: 1;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 4px;
    border-radius: 12px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
    scrollbar-width: thin;
  }

  .bj-bulk-rows {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .bj-bulk-row {
    display: grid;
    grid-template-columns: auto 38px minmax(0, 1fr) auto;
    align-items: center;
    gap: 11px;
    padding: 7px 10px;
    border-radius: 8px;
    border: 1px solid transparent;
    cursor: pointer;
    transition:
      background-color 110ms ease,
      border-color 110ms ease;
  }

  .bj-bulk-row:hover:not(.is-present) {
    background: var(--bj-control-bg);
  }

  .bj-bulk-row.is-selected {
    background: var(--bj-row-selected-bg);
    border-color: var(--bj-row-selected-border);
  }

  .bj-bulk-row.is-present {
    opacity: 0.52;
    cursor: default;
  }

  .bj-bulk-avatar {
    width: 38px;
    height: 38px;
    border-radius: 7px;
    overflow: hidden;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--bj-surface-2);
    border: 1px solid var(--bj-hairline);
    color: var(--bj-muted);
    font-size: 0.875rem;
  }

  .bj-bulk-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .bj-bulk-row-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .bj-bulk-row-name {
    font-size: 0.84375rem;
    font-weight: 600;
    color: var(--bj-text);
    line-height: 1.25;
    overflow-wrap: anywhere;
  }

  .bj-bulk-row-meta {
    font-size: 0.72rem;
    color: var(--bj-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-bulk-row-tags {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex: 0 0 auto;
  }

  .bj-bulk-present-badge {
    padding: 3px 8px;
    border-radius: 999px;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    font-size: 0.6875rem;
    font-weight: 500;
    color: var(--bj-muted);
    white-space: nowrap;
  }

  .bj-bulk-cr-pill {
    padding: 3px 8px;
    border-radius: 6px;
    background: var(--bj-surface-2);
    border: 1px solid var(--bj-hairline);
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--bj-text-2);
    white-space: nowrap;
  }

  .bj-bulk-state {
    min-height: 220px;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 28px 20px;
    gap: 8px;
    color: var(--bj-muted);
  }

  .bj-bulk-state-icon {
    font-size: 1.35rem;
    opacity: 0.72;
    margin-bottom: 2px;
  }

  .bj-bulk-state h2 {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--bj-text);
  }

  .bj-bulk-state p {
    margin: 0 0 6px;
    font-size: 0.8rem;
    color: var(--bj-muted);
  }

  .bj-bulk-footer {
    z-index: 2;
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
    padding-top: 12px;
    border-top: 1px solid var(--bj-hairline);
  }

  .bj-bulk-secondary-btn,
  .bj-bulk-primary-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 36px;
    padding: 0 16px;
    border-radius: 8px;
    font-size: 0.8125rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color 120ms ease,
      border-color 120ms ease,
      opacity 120ms ease,
      transform 80ms ease;
  }

  .bj-bulk-secondary-btn {
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-text);
  }

  .bj-bulk-secondary-btn:hover:not(:disabled) {
    background: var(--bj-control-hover);
  }

  .bj-bulk-primary-btn {
    border: 1px solid transparent;
    background: var(--bj-accent);
    color: var(--bj-accent-ink);
  }

  .bj-bulk-primary-btn:hover:not(:disabled) {
    opacity: 0.9;
  }

  .bj-bulk-secondary-btn:active:not(:disabled),
  .bj-bulk-primary-btn:active:not(:disabled) {
    transform: scale(0.985);
  }

  .bj-bulk-secondary-btn:disabled,
  .bj-bulk-primary-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .bj-bulk-shell :is(button, input[type="checkbox"]):focus-visible {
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

  @container bestiary-window (max-width: 640px) {
    .bj-bulk-shell {
      padding: 14px 14px 12px;
    }

    .bj-bulk-selects {
      grid-template-columns: minmax(0, 1fr);
    }

    .bj-bulk-cr-group {
      width: 100%;
      justify-content: space-between;
    }

    .bj-bulk-row {
      grid-template-columns: auto 34px minmax(0, 1fr);
    }

    .bj-bulk-row-tags {
      grid-column: 2 / -1;
      justify-content: flex-start;
    }
  }
</style>
