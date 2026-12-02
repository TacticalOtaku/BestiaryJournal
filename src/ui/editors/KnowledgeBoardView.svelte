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
  let searchInputEl = $state(null);

  let query = $state("");
  let bulkUserId = $state("");
  let applying = $state(false);

  const selectedUuids = new SvelteSet();
  const brokenImages = new SvelteSet();

  let scopeValue = $derived(context?.scopeId ?? "");
  let familyValue = $derived(context?.familyId ?? "");
  let bulkTierValue = $derived(
    String(
      context?.tierOptions?.find((opt) => opt.selected)?.value ??
        context?.tierOptions?.[0]?.value ??
        0,
    ),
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
      value: item.id,
      label: item.label,
    })),
  );

  const familyOptions = $derived(
    (context?.families ?? []).map((item) => ({
      value: item.id,
      label: item.label,
    })),
  );

  const tierOptions = $derived(
    (context?.tierOptions ?? []).map((opt) => ({
      value: String(opt.value),
      label: opt.label,
    })),
  );

  const userOptions = $derived([
    { value: "", label: t("BESTIARY.Board.WholeParty") },
    ...(context?.players ?? []).map((user) => ({
      value: user.id,
      label: user.name,
    })),
  ]);

  const players = $derived(context?.players ?? []);
  const allRows = $derived(context?.rows ?? []);
  const normalizedQuery = $derived(query.trim().toLocaleLowerCase());

  const visibleRows = $derived.by(() => {
    if (!normalizedQuery) return allRows;
    return allRows.filter((row) =>
      (row.searchText ?? row.name?.toLocaleLowerCase() ?? "").includes(normalizedQuery),
    );
  });

  const visibleUnlockedUuids = $derived(
    visibleRows.filter((row) => !row.locked).map((row) => row.uuid),
  );

  const visibleSelectedUuids = $derived(
    visibleUnlockedUuids.filter((uuid) => selectedUuids.has(uuid)),
  );

  const allVisibleSelected = $derived(
    visibleUnlockedUuids.length > 0 &&
      visibleSelectedUuids.length === visibleUnlockedUuids.length,
  );

  const someVisibleSelected = $derived(
    visibleSelectedUuids.length > 0 &&
      visibleSelectedUuids.length < visibleUnlockedUuids.length,
  );

  function handleScopeChange(nextScope) {
    untrack(() => selectedUuids.clear());
    app?.setScope?.(nextScope);
  }

  function handleFamilyChange(nextFamily) {
    untrack(() => selectedUuids.clear());
    app?.setFamily?.(nextFamily);
  }

  function toggleRow(uuid, locked) {
    if (locked) return;
    if (selectedUuids.has(uuid)) selectedUuids.delete(uuid);
    else selectedUuids.add(uuid);
  }

  function toggleAllVisible(event) {
    const checked = Boolean(event.currentTarget.checked);
    for (const uuid of visibleUnlockedUuids) {
      if (checked) selectedUuids.add(uuid);
      else selectedUuids.delete(uuid);
    }
  }

  function clearSelection() {
    selectedUuids.clear();
  }

  function clearSearch() {
    query = "";
    searchInputEl?.focus();
  }

  async function handleApplySelected() {
    if (!visibleSelectedUuids.length || applying) return;
    applying = true;
    try {
      const uuids = [...visibleSelectedUuids];
      const ok = await app?.applyBulk?.({
        uuids,
        tier: Number(bulkTierValue),
        userId: bulkUserId,
        confirm: false,
      });
      if (ok) {
        for (const uuid of uuids) selectedUuids.delete(uuid);
      }
    } finally {
      applying = false;
    }
  }

  async function handleApplyAll() {
    if (!visibleUnlockedUuids.length || applying) return;
    applying = true;
    try {
      await app?.applyBulk?.({
        uuids: [...visibleUnlockedUuids],
        tier: Number(bulkTierValue),
        userId: bulkUserId,
        confirm: true,
      });
    } finally {
      applying = false;
    }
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

<div bind:this={rootEl} class="bj-board-shell">
  <div class="bj-board-glow" style={ambientStyle} aria-hidden="true"></div>

  <header class="bj-board-header">
    <div class="bj-board-heading">
      <h1 class="bj-board-title">{t("BESTIARY.Board.Title")}</h1>
      <p class="bj-board-lead">{t("BESTIARY.Board.Hint")}</p>
    </div>

    <div class="bj-board-filters">
      <label class="bj-board-search">
        <i class="fa-solid fa-magnifying-glass bj-board-search-icon" aria-hidden="true"></i>
        <span class="bj-sr-only">{t("BESTIARY.Board.Search")}</span>
        <input
          bind:this={searchInputEl}
          bind:value={query}
          type="text"
          role="searchbox"
          inputmode="search"
          autocomplete="off"
          spellcheck="false"
          class="bj-board-search-input"
          placeholder={t("BESTIARY.Board.Search")}
        />
        {#if query}
          <button
            type="button"
            class="bj-board-search-clear"
            aria-label={t("BESTIARY.ClearSearch")}
            onclick={clearSearch}
          >
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        {:else}
          <kbd class="bj-board-kbd" aria-hidden="true">/</kbd>
        {/if}
      </label>

      <div class="bj-board-select-field">
        <span class="bj-board-label">{t("BESTIARY.Board.Scope")}</span>
        <SortSelect
          bind:value={scopeValue}
          options={scopeOptions}
          ariaLabel={t("BESTIARY.Board.Scope")}
          align="left"
          fullWidth
          onChange={handleScopeChange}
        />
      </div>

      {#if context?.hasFamilies}
        <div class="bj-board-select-field">
          <span class="bj-board-label">{t("BESTIARY.Board.Family")}</span>
          <SortSelect
            bind:value={familyValue}
            options={familyOptions}
            ariaLabel={t("BESTIARY.Board.Family")}
            align="left"
            fullWidth
            onChange={handleFamilyChange}
          />
        </div>
      {/if}
    </div>
  </header>

  <section
    class={["bj-board-bulk", { "has-selection": visibleSelectedUuids.length > 0 }]}
    aria-label={t("BESTIARY.Board.BulkTier")}
  >
    <div class="bj-board-selection-bar">
      <span class="bj-board-selection-status">
        {visibleSelectedUuids.length > 0
          ? format("BESTIARY.Board.SelectedCount", { count: visibleSelectedUuids.length })
          : t("BESTIARY.Board.SelectHint")}
      </span>

      {#if selectedUuids.size > 0}
        <button type="button" class="bj-board-ghost-btn" onclick={clearSelection}>
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          <span>{t("BESTIARY.ClearAll")}</span>
        </button>
      {/if}
    </div>

    <div class="bj-board-bulk-actions">
      <div class="bj-board-inline-field">
        <span class="bj-board-label">{t("BESTIARY.Board.BulkTier")}</span>
        <SortSelect
          bind:value={bulkTierValue}
          options={tierOptions}
          ariaLabel={t("BESTIARY.Board.BulkTier")}
          align="left"
        />
      </div>

      <div class="bj-board-inline-field">
        <span class="bj-board-label">{t("BESTIARY.Board.BulkWho")}</span>
        <SortSelect
          bind:value={bulkUserId}
          options={userOptions}
          ariaLabel={t("BESTIARY.Board.BulkWho")}
          align="left"
        />
      </div>

      <button
        type="button"
        class="bj-board-primary-btn"
        disabled={visibleSelectedUuids.length === 0 || !players.length || applying}
        onclick={handleApplySelected}
      >
        <i class="fa-solid fa-check-double" aria-hidden="true"></i>
        <span>{format("BESTIARY.Board.ApplySelected", { count: visibleSelectedUuids.length })}</span>
      </button>

      <button
        type="button"
        class="bj-board-secondary-btn"
        disabled={visibleUnlockedUuids.length === 0 || !players.length || applying}
        onclick={handleApplyAll}
      >
        <span>{format("BESTIARY.Board.ApplyAll", { count: visibleUnlockedUuids.length })}</span>
      </button>
    </div>
  </section>

  <div class="bj-board-surface">
    {#if !players.length}
      <div class="bj-board-state">
        <i class="fa-solid fa-user-slash bj-board-state-icon" aria-hidden="true"></i>
        <h2>{t("BESTIARY.Board.NoPlayers")}</h2>
      </div>
    {:else if allRows.length === 0}
      <div class="bj-board-state">
        <i class="fa-solid fa-inbox bj-board-state-icon" aria-hidden="true"></i>
        <h2>{t("BESTIARY.Board.NoCreatures")}</h2>
      </div>
    {:else if visibleRows.length === 0}
      <div class="bj-board-state">
        <i class="fa-solid fa-magnifying-glass bj-board-state-icon" aria-hidden="true"></i>
        <h2>{t("BESTIARY.NoMatchingCreatures")}</h2>
        <p>{t("BESTIARY.Home.NoMatchingHint")}</p>
        <button type="button" class="bj-board-secondary-btn" onclick={clearSearch}>
          {t("BESTIARY.ClearSearch")}
        </button>
      </div>
    {:else}
      <div class="bj-board-table-wrap bestiary-scrollable">
        <table class="bj-board-table">
          <thead>
            <tr>
              <th scope="col" class="bj-board-check-col">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  indeterminate={someVisibleSelected}
                  disabled={visibleUnlockedUuids.length === 0}
                  aria-label={t("BESTIARY.Board.SelectAllVisible")}
                  onchange={toggleAllVisible}
                />
              </th>
              <th scope="col" class="bj-board-creature-col">{t("BESTIARY.Creature")}</th>
              <th scope="col" class="bj-board-party-col">{t("BESTIARY.Board.PartyColumn")}</th>
              {#each players as player (player.id)}
                <th scope="col" class="bj-board-player-col">
                  <span class="bj-board-player-heading">
                    <span
                      class="bj-board-player-dot"
                      style={`--user-color: ${player.color || "var(--bj-muted)"};`}
                      aria-hidden="true"
                    ></span>
                    <span class="bj-board-player-name">{player.name}</span>
                  </span>
                </th>
              {/each}
            </tr>
          </thead>

          <tbody>
            {#each visibleRows as row (row.uuid)}
              {@const selected = !row.locked && selectedUuids.has(row.uuid)}
              {@const broken = brokenImages.has(row.uuid)}
              <tr class={{ "is-locked": row.locked, "is-selected": selected }}>
                <td class="bj-board-check-col">
                  <input
                    type="checkbox"
                    checked={selected}
                    disabled={row.locked}
                    aria-label={format("BESTIARY.Board.SelectRow", { name: row.name })}
                    onchange={() => toggleRow(row.uuid, row.locked)}
                  />
                </td>

                <th scope="row" class="bj-board-creature-cell">
                  <div class="bj-board-creature-inner">
                    <div class="bj-board-avatar">
                      {#if row.img && !broken}
                        <img
                          src={row.img}
                          alt=""
                          loading="lazy"
                          onerror={() => brokenImages.add(row.uuid)}
                        />
                      {:else}
                        <i class="fa-solid fa-dragon" aria-hidden="true"></i>
                      {/if}
                    </div>
                    <span class="bj-board-creature-name">{row.name}</span>
                    {#if row.locked}
                      <i
                        class="fa-solid fa-lock bj-board-lock-icon"
                        data-tooltip={t("BESTIARY.Lock.Locked")}
                        aria-label={t("BESTIARY.Lock.Locked")}
                      ></i>
                    {/if}
                  </div>
                </th>

                <td class="bj-board-party-col">
                  <select
                    class={["bj-board-tier-select", "is-party", { "is-mixed": row.partyIsMixed }]}
                    value={row.partyTier}
                    disabled={row.locked}
                    aria-label={`${t("BESTIARY.Board.PartyColumn")}: ${row.name}`}
                    onchange={(e) => app?.setPartyTier?.(row.uuid, e.currentTarget.value)}
                  >
                    {#each row.partyOptions as opt (opt.value)}
                      <option value={String(opt.value)}>{opt.label}</option>
                    {/each}
                  </select>
                </td>

                {#each row.cells as cell (cell.userId)}
                  <td>
                    <select
                      class="bj-board-tier-select"
                      value={cell.tier}
                      disabled={row.locked}
                      aria-label={row.name}
                      onchange={(e) => app?.setPlayerTier?.(row.uuid, cell.userId, e.currentTarget.value)}
                    >
                      {#each cell.options as opt (opt.value)}
                        <option value={String(opt.value)}>{opt.label}</option>
                      {/each}
                    </select>
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>

<style>
  .bj-board-shell {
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
    --bj-sort-height: 32px;

    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    padding: 18px 22px 18px;
    gap: 12px;
    background: var(--bj-canvas-bg);
    color: var(--bj-text);
    font-family: var(--suite-font-body, "Bestiary Onest", system-ui, sans-serif);
    overflow: hidden;
  }

  :global([data-theme="parchment"]) .bj-board-shell,
  :global(.theme-light) .bj-board-shell {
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
  }

  .bj-board-glow {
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

  .bj-board-header,
  .bj-board-bulk,
  .bj-board-surface {
    position: relative;
  }

  .bj-board-header {
    z-index: 30;
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .bj-board-heading {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .bj-board-title {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 700;
    line-height: 1.15;
    letter-spacing: -0.02em;
    color: var(--bj-text);
  }

  .bj-board-lead {
    margin: 2px 0 0;
    font-size: 0.8125rem;
    line-height: 1.4;
    color: var(--bj-muted);
  }

  .bj-board-filters {
    display: flex;
    align-items: flex-end;
    gap: 10px;
    flex-wrap: wrap;
    padding: 11px 13px;
    border-radius: 12px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
    overflow: visible;
  }

  .bj-board-search {
    position: relative;
    flex: 1.4 1 220px;
    min-width: 0;
    display: flex;
    align-items: center;
    height: 32px;
    padding: 0 10px;
    gap: 8px;
    border-radius: 7px;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    transition:
      border-color 140ms ease,
      background-color 140ms ease,
      box-shadow 140ms ease;
  }

  .bj-board-search:focus-within {
    border-color: var(--bj-focus-border);
    background: var(--bj-surface-2);
    box-shadow: 0 0 0 2px var(--bj-focus-ring);
  }

  .bj-board-search-icon {
    flex: 0 0 auto;
    font-size: 0.75rem;
    color: var(--bj-muted);
  }

  .bj-board-search-input {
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

  .bj-board-search-input:focus,
  .bj-board-search-input:focus-visible {
    outline: none;
    box-shadow: none;
  }

  .bj-board-search-input::placeholder {
    color: var(--bj-muted);
  }

  .bj-board-search-input::-webkit-search-cancel-button {
    display: none;
    -webkit-appearance: none;
    appearance: none;
  }

  .bj-board-kbd {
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

  .bj-board-search-clear {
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

  .bj-board-search-clear:hover {
    color: var(--bj-text);
    background: var(--bj-control-hover);
  }

  .bj-board-select-field {
    flex: 1 1 180px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .bj-board-label {
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--bj-muted);
    white-space: nowrap;
  }

  .bj-board-bulk {
    z-index: 20;
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    padding: 9px 13px;
    border-radius: 12px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
    overflow: visible;
    transition: border-color 140ms ease;
  }

  .bj-board-bulk.has-selection {
    border-color: var(--bj-hairline-strong);
  }

  .bj-board-selection-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .bj-board-selection-status {
    font-size: 0.78rem;
    color: var(--bj-muted);
  }

  .bj-board-bulk.has-selection .bj-board-selection-status {
    color: var(--bj-text);
    font-weight: 600;
  }

  .bj-board-ghost-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 9px;
    border-radius: 6px;
    border: 1px solid var(--bj-hairline-strong);
    background: transparent;
    color: var(--bj-muted);
    font-size: 0.72rem;
    font-weight: 500;
    cursor: pointer;
  }

  .bj-board-ghost-btn:hover {
    color: var(--bj-text);
    background: var(--bj-control-hover);
  }

  .bj-board-bulk-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .bj-board-inline-field {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .bj-board-primary-btn,
  .bj-board-secondary-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    height: 32px;
    padding: 0 13px;
    border-radius: 7px;
    font-size: 0.78rem;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color 120ms ease,
      border-color 120ms ease,
      opacity 120ms ease,
      transform 80ms ease;
  }

  .bj-board-primary-btn {
    border: 1px solid transparent;
    background: var(--bj-accent);
    color: var(--bj-accent-ink);
  }

  .bj-board-primary-btn:hover:not(:disabled) {
    opacity: 0.9;
  }

  .bj-board-secondary-btn {
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-text);
  }

  .bj-board-secondary-btn:hover:not(:disabled) {
    background: var(--bj-control-hover);
  }

  .bj-board-primary-btn:disabled,
  .bj-board-secondary-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .bj-board-surface {
    z-index: 1;
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    border-radius: 12px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
    overflow: hidden;
  }

  .bj-board-table-wrap {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    scrollbar-width: thin;
  }

  .bj-board-table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    font-size: 0.8125rem;
  }

  .bj-board-table thead th {
    position: sticky;
    top: 0;
    z-index: 5;
    padding: 10px 10px;
    border-bottom: 1px solid var(--bj-hairline-strong);
    background: var(--bj-surface-2);
    color: var(--bj-muted);
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    text-align: left;
    white-space: nowrap;
  }

  .bj-board-table tbody td,
  .bj-board-table tbody th {
    padding: 7px 10px;
    border-bottom: 1px solid var(--bj-hairline);
    vertical-align: middle;
  }

  .bj-board-table tbody tr:last-child td,
  .bj-board-table tbody tr:last-child th {
    border-bottom: 0;
  }

  .bj-board-table tbody tr {
    transition: background-color 110ms ease;
  }

  .bj-board-table tbody tr:hover:not(.is-locked) {
    background: var(--bj-control-bg);
  }

  .bj-board-table tbody tr.is-selected {
    background: var(--bj-row-selected-bg);
  }

  .bj-board-table tbody tr.is-locked {
    opacity: 0.56;
  }

  .bj-board-check-col {
    width: 38px;
    text-align: center !important;
  }

  .bj-board-creature-col {
    min-width: 200px;
  }

  .bj-board-party-col {
    min-width: 145px;
    border-right: 1px solid var(--bj-hairline);
  }

  .bj-board-player-col {
    min-width: 136px;
  }

  .bj-board-player-heading {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 150px;
  }

  .bj-board-player-dot {
    flex: 0 0 auto;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--user-color, var(--bj-muted));
  }

  .bj-board-player-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-board-creature-cell {
    font-weight: 600;
    text-align: left;
    color: var(--bj-text);
  }

  .bj-board-creature-inner {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .bj-board-avatar {
    flex: 0 0 auto;
    width: 32px;
    height: 32px;
    border-radius: 7px;
    overflow: hidden;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--bj-surface-2);
    border: 1px solid var(--bj-hairline);
    color: var(--bj-muted);
    font-size: 0.78rem;
  }

  .bj-board-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .bj-board-creature-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-board-lock-icon {
    flex: 0 0 auto;
    font-size: 0.72rem;
    color: var(--bj-muted);
  }

  .bj-board-tier-select {
    width: 100%;
    min-width: 118px;
    height: 29px;
    padding: 0 8px;
    border-radius: 6px;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-text);
    font-size: 0.75rem;
    font-weight: 500;
    cursor: pointer;
    transition:
      border-color 120ms ease,
      background-color 120ms ease;
  }

  .bj-board-tier-select:hover:not(:disabled) {
    background: var(--bj-control-hover);
  }

  .bj-board-tier-select:focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 1px;
  }

  .bj-board-tier-select.is-mixed {
    color: var(--bj-muted);
    font-style: italic;
  }

  .bj-board-tier-select:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .bj-board-state {
    flex: 1 1 auto;
    min-height: 220px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 28px 20px;
    gap: 8px;
    color: var(--bj-muted);
  }

  .bj-board-state-icon {
    font-size: 1.35rem;
    opacity: 0.72;
    margin-bottom: 2px;
  }

  .bj-board-state h2 {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--bj-text);
  }

  .bj-board-state p {
    margin: 0 0 6px;
    font-size: 0.8rem;
    color: var(--bj-muted);
  }

  .bj-board-shell :is(button, input[type="checkbox"]):focus-visible {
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

  @container bestiary-window (max-width: 720px) {
    .bj-board-shell {
      padding: 14px 14px 14px;
    }

    .bj-board-inline-field {
      flex: 1 1 auto;
    }
  }
</style>
