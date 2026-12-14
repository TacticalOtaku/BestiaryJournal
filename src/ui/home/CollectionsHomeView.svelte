<script>
  import { onMount } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { compareText, splitDisplayName } from "../../../scripts/core/display-names.js";
  import { formatCount, localize } from "../../../scripts/foundry/foundry-runtime.js";
  import {
    animateViewPanel,
    createScopedMotion,
    MOTION_SPEC,
    resolveMotionLevel,
  } from "../../motion/motion-language.js";
  import { extractCoverGlowColor } from "./ambient-color.js";
  import SortSelect from "../shared/SortSelect.svelte";

  let {
    sections = [],
    isGM = false,
    app = null,
    onOpenCollection = null,
    onAmbientChange = null,
  } = $props();

  let rootEl = $state(null);
  let searchInput = $state(null);
  let filtersEl = $state(null);

  function handleCardEnter(event, section) {
    const img = event.currentTarget?.querySelector?.(".bj-collection-poster > img");
    const color = extractCoverGlowColor(img, section.image);
    if (color) onAmbientChange?.(color);
  }

  function handleCardLeave() {
    onAmbientChange?.(null);
  }

  let searchQuery = $state("");
  let filtersOpen = $state(false);
  let progressFilter = $state("all");
  let onlyWithFamilies = $state(false);
  let onlyLocked = $state(false);
  let onlyHidden = $state(false);
  let sortMode = $state("default");
  const failedImages = new SvelteSet();

  const normalizedQuery = $derived(searchQuery.trim().toLocaleLowerCase());

  const activeFilterCount = $derived(
    Number(progressFilter !== "all") +
      Number(onlyWithFamilies) +
      Number(onlyLocked) +
      Number(isGM && onlyHidden),
  );

  const isFiltered = $derived(Boolean(normalizedQuery || activeFilterCount > 0));
  const hasAnyRefinement = $derived(activeFilterCount > 0 || sortMode !== "default");
  const canReorder = $derived(isGM && !isFiltered && sortMode === "default" && sections.length > 1);

  const sortOptions = $derived([
    { value: "default", label: localize("BESTIARY.Home.SortDefault") },
    { value: "name-asc", label: localize("BESTIARY.SortNameAsc") },
    { value: "name-desc", label: localize("BESTIARY.SortNameDesc") },
    { value: "progress-desc", label: localize("BESTIARY.Home.SortProgressDesc") },
    { value: "count-desc", label: localize("BESTIARY.Home.SortCountDesc") },
  ]);

  let draggedSectionId = $state(null);
  let dropTargetId = $state(null);
  let dropPosition = $state("before");

  function sectionPercent(section) {
    const known = Number(section.progress?.known ?? 0);
    const total = Number(section.progress?.total ?? 0);
    return total > 0 ? Math.round((known / total) * 100) : 0;
  }

  const visibleSections = $derived.by(() => {
    const filtered = sections.filter((section) => {
      if (normalizedQuery) {
        const sectionText = section.searchText ?? (section.name ?? "").toLocaleLowerCase();
        const creatureText = section.creatureSearchText ?? "";
        if (!sectionText.includes(normalizedQuery) && !creatureText.includes(normalizedQuery)) return false;
      }

      const pct = sectionPercent(section);
      if (progressFilter === "unstudied" && pct !== 0) return false;
      if (progressFilter === "in-progress" && (pct <= 0 || pct >= 100)) return false;
      if (progressFilter === "complete" && pct < 100) return false;

      if (onlyWithFamilies && !(section.familyCount > 0)) return false;
      if (onlyLocked && !section.isLocked) return false;
      if (isGM && onlyHidden && !section.isHidden) return false;

      return true;
    });

    if (sortMode === "default") return filtered;
    return filtered.toSorted((a, b) => {
      if (sortMode === "name-asc") return compareText(a.name, b.name);
      if (sortMode === "name-desc") return compareText(b.name, a.name);
      if (sortMode === "progress-desc") {
        return sectionPercent(b) - sectionPercent(a) || compareText(a.name, b.name);
      }
      if (sortMode === "count-desc") {
        return (b.creatureCount ?? 0) - (a.creatureCount ?? 0) || compareText(a.name, b.name);
      }
      return 0;
    });
  });

  const countLabel = $derived(
    isFiltered
      ? game.i18n
          .format("BESTIARY.Home.FilteredCount", {
            shown: visibleSections.length,
            total: sections.length,
          })
          .toLocaleUpperCase()
      : formatCount("BESTIARY.Count.Collections", sections.length).toLocaleUpperCase(),
  );

  function computeProgress(section) {
    const known = Number(section.progress?.known ?? 0);
    const total = Number(section.progress?.total ?? 0);
    const percent = total > 0 ? Math.round((known / total) * 100) : 0;

    let color = "var(--bj-bar-low)";
    if (percent >= 100) color = "var(--bj-bar-complete)";
    else if (percent >= 50) color = "var(--bj-bar-high)";
    else if (percent >= 25) color = "var(--bj-bar-mid)";

    const subtitle =
      total > 0
        ? game.i18n.format("BESTIARY.Home.StudiedOf", { known, total })
        : formatCount("BESTIARY.Count.Creatures", section.creatureCount ?? 0);

    const badgeText =
      (section.familyCount ?? 0) > 0
        ? game.i18n.format("BESTIARY.Home.FamiliesShort", { count: section.familyCount })
        : game.i18n.format("BESTIARY.Home.CreaturesShort", { count: section.creatureCount ?? 0 });

    return { percent, color, subtitle, badgeText };
  }

  function resetFilters() {
    progressFilter = "all";
    onlyWithFamilies = false;
    onlyLocked = false;
    onlyHidden = false;
    sortMode = "default";
  }

  function resetAll() {
    searchQuery = "";
    resetFilters();
  }

  function handleSectionContextMenu(event, section) {
    if (!isGM) return;
    event.preventDefault();
    app?.openSectionContextMenu?.(event, section.id, {
      isHidden: section.isHidden,
      isLocked: section.isLocked,
    });
  }

  function handleCardDragStart(event, section) {
    if (!canReorder) return;
    draggedSectionId = section.id;
    dropTargetId = null;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", section.id);
    }
  }

  function handleCardDragOver(event, section) {
    if (!canReorder || !draggedSectionId || draggedSectionId === section.id) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    const rect = event.currentTarget.getBoundingClientRect();
    dropPosition = event.clientX < rect.left + rect.width / 2 ? "before" : "after";
    dropTargetId = section.id;
  }

  function handleCardDragLeave(event, section) {
    if (!event.currentTarget.contains(event.relatedTarget) && dropTargetId === section.id) {
      dropTargetId = null;
    }
  }

  function handleCardDrop(event, section) {
    if (!canReorder || !draggedSectionId || draggedSectionId === section.id) return;
    event.preventDefault();
    const order = sections.map((entry) => entry.id);
    const fromIndex = order.indexOf(draggedSectionId);
    if (fromIndex === -1) {
      draggedSectionId = null;
      dropTargetId = null;
      return;
    }
    order.splice(fromIndex, 1);
    const targetIndex = order.indexOf(section.id);
    if (targetIndex === -1) {
      draggedSectionId = null;
      dropTargetId = null;
      return;
    }
    const insertIndex = dropPosition === "after" ? targetIndex + 1 : targetIndex;
    order.splice(insertIndex, 0, draggedSectionId);
    draggedSectionId = null;
    dropTargetId = null;
    app?.reorderSections?.(order);
  }

  function handleCardDragEnd() {
    draggedSectionId = null;
    dropTargetId = null;
  }

  function handleWindowKeydown(event) {
    if (!app?.element?.contains(document.activeElement) && document.activeElement !== document.body) {
      return;
    }
    const tag = document.activeElement?.tagName;
    if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(tag)) {
      event.preventDefault();
      searchInput?.focus();
    } else if (event.key === "Escape" && (searchQuery || filtersOpen)) {
      event.preventDefault();
      event.stopPropagation();
      if (searchQuery) {
        searchQuery = "";
        searchInput?.focus();
      } else {
        filtersOpen = false;
      }
    }
  }

  $effect(() => {
    if (!filtersOpen || !filtersEl) return;
    return animateViewPanel(filtersEl, filtersEl);
  });

  onMount(() => {
    if (!rootEl) return;
    const level = resolveMotionLevel(rootEl);
    if (level === "off") return;

    return createScopedMotion(rootEl, ({ gsap }) => {
      const heroTargets = rootEl.querySelectorAll(".bj-home-eyebrow, .bj-home-title");
      const cards = rootEl.querySelectorAll(".bj-collection-card");
      const bars = rootEl.querySelectorAll(".bj-progress-fill");

      if (level === "reduced") {
        gsap.fromTo(
          [...heroTargets, ...cards],
          { opacity: 0 },
          {
            opacity: 1,
            duration: MOTION_SPEC.duration.micro,
            ease: MOTION_SPEC.easeOut,
            clearProps: "opacity",
          },
        );
        return;
      }

      const tl = gsap.timeline({ defaults: { ease: MOTION_SPEC.easeOut } });
      if (heroTargets.length) {
        tl.fromTo(
          heroTargets,
          { autoAlpha: 0, y: 10 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.24,
            stagger: 0.05,
            clearProps: "transform,opacity,visibility",
          },
        );
      }
      if (cards.length) {
        tl.fromTo(
          cards,
          { autoAlpha: 0, y: 16, scale: 0.98 },
          {
            autoAlpha: 1,
            y: 0,
            scale: 1,
            duration: 0.3,
            stagger: { amount: Math.min(cards.length * 0.04, 0.24), from: "start" },
            clearProps: "transform,opacity,visibility",
          },
          heroTargets.length ? "-=0.14" : 0,
        );
      }
      if (bars.length) {
        tl.fromTo(
          bars,
          { scaleX: 0, transformOrigin: "left center" },
          {
            scaleX: 1,
            duration: 0.36,
            stagger: { amount: Math.min(bars.length * 0.03, 0.18), from: "start" },
            clearProps: "transform",
          },
          "-=0.18",
        );
      }
    });
  });
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<div bind:this={rootEl} class="bj-home-shell">
  <main class="bj-home-scroll bestiary-scrollable">
    <header class="bj-home-hero">
      <div class="bj-home-heading">
        <p class="bj-home-eyebrow" aria-live="polite">{countLabel}</p>
        <h1 class="bj-home-title">{localize("BESTIARY.Collections")}</h1>
      </div>

      <div class="bj-home-controls">
        <search class="bj-home-search-landmark">
          <label class="bj-home-search">
            <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
            <input
              bind:this={searchInput}
              type="search"
              bind:value={searchQuery}
              placeholder={localize("BESTIARY.Home.SearchPlaceholder")}
              aria-label={localize("BESTIARY.Home.SearchPlaceholder")}
            />
            {#if searchQuery}
              <button
                type="button"
                class="bj-home-search-clear"
                onclick={() => {
                  searchQuery = "";
                  searchInput?.focus();
                }}
                aria-label={localize("BESTIARY.ClearSearch")}
              >
                <i class="fa-solid fa-xmark" aria-hidden="true"></i>
              </button>
            {:else}
              <kbd class="bj-search-kbd" aria-hidden="true">/</kbd>
            {/if}
          </label>
        </search>

        <button
          type="button"
          class={["bj-home-pill-btn", { "is-active": filtersOpen || activeFilterCount > 0 }]}
          aria-expanded={filtersOpen ? "true" : "false"}
          onclick={() => (filtersOpen = !filtersOpen)}
        >
          <i class="fa-solid fa-sliders" aria-hidden="true"></i>
          <span>{localize("BESTIARY.Filters")}</span>
          {#if activeFilterCount > 0}
            <span class="bj-filter-badge">{activeFilterCount}</span>
          {/if}
        </button>
      </div>
    </header>

    {#if filtersOpen}
      <section
        bind:this={filtersEl}
        class="bj-filters-panel"
        aria-label={localize("BESTIARY.Filters")}
      >
        <div class="bj-filter-group">
          <span class="bj-filter-label">{localize("BESTIARY.Home.FilterProgress")}</span>
          <div class="bj-segmented" role="group" aria-label={localize("BESTIARY.Home.FilterProgress")}>
            {#each [
              { id: "all", label: localize("BESTIARY.Home.FilterAll") },
              { id: "unstudied", label: localize("BESTIARY.Home.FilterUnstudied") },
              { id: "in-progress", label: localize("BESTIARY.Home.FilterInProgress") },
              { id: "complete", label: localize("BESTIARY.Home.FilterComplete") },
            ] as option (option.id)}
              <button
                type="button"
                class={["bj-segmented-btn", { "is-active": progressFilter === option.id }]}
                aria-pressed={progressFilter === option.id ? "true" : "false"}
                onclick={() => (progressFilter = option.id)}
              >
                <span>{option.label}</span>
              </button>
            {/each}
          </div>
        </div>

        <div class="bj-filter-group">
          <span class="bj-filter-label">{localize("BESTIARY.Home.FilterFlags")}</span>
          <div class="bj-filter-pills">
            <button
              type="button"
              class={["bj-filter-chip", { "is-active": onlyWithFamilies }]}
              aria-pressed={onlyWithFamilies ? "true" : "false"}
              onclick={() => (onlyWithFamilies = !onlyWithFamilies)}
            >
              <span>{localize("BESTIARY.Home.FilterHasFamilies")}</span>
            </button>
            <button
              type="button"
              class={["bj-filter-chip", { "is-active": onlyLocked }]}
              aria-pressed={onlyLocked ? "true" : "false"}
              onclick={() => (onlyLocked = !onlyLocked)}
            >
              <i class="fa-solid fa-thumbtack" aria-hidden="true"></i>
              <span>{localize("BESTIARY.Home.FilterLocked")}</span>
            </button>
            {#if isGM}
              <button
                type="button"
                class={["bj-filter-chip", { "is-active": onlyHidden }]}
                aria-pressed={onlyHidden ? "true" : "false"}
                onclick={() => (onlyHidden = !onlyHidden)}
              >
                <i class="fa-solid fa-eye-slash" aria-hidden="true"></i>
                <span>{localize("BESTIARY.Home.FilterHidden")}</span>
              </button>
            {/if}
          </div>
        </div>

        <div class="bj-filter-group bj-filter-sort-group">
          <div class="bj-filter-sort">
            <span class="bj-filter-label">{localize("BESTIARY.Home.FilterSort")}</span>
            <SortSelect
              bind:value={sortMode}
              options={sortOptions}
              ariaLabel={localize("BESTIARY.Home.FilterSort")}
            />
          </div>

          <button
            type="button"
            class="bj-filter-reset"
            disabled={!hasAnyRefinement}
            data-tooltip={localize("BESTIARY.Reset")}
            aria-label={localize("BESTIARY.Reset")}
            onclick={resetFilters}
          >
            <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
          </button>
        </div>
      </section>
    {/if}

    {#if visibleSections.length}
      <section class="bj-home-grid" aria-label={localize("BESTIARY.Collections")}>
        {#each visibleSections as section (section.id)}
          {@const meta = computeProgress(section)}
          {@const titleParts = splitDisplayName(section.name)}
          {@const hasCover = Boolean(section.image && !failedImages.has(section.image))}
          <article
            class={[
              "bj-collection-card",
              {
                "is-hidden-entry": section.isHidden,
                "is-reorderable": canReorder,
                "is-dragging": draggedSectionId === section.id,
                "is-drop-before": dropTargetId === section.id && dropPosition === "before",
                "is-drop-after": dropTargetId === section.id && dropPosition === "after",
              },
            ]}
            data-section-id={section.id}
            data-hidden={String(section.isHidden)}
            data-locked={String(section.isLocked)}
            draggable={canReorder}
            onmouseenter={(event) => handleCardEnter(event, section)}
            onmouseleave={handleCardLeave}
            ondragstart={(event) => handleCardDragStart(event, section)}
            ondragover={(event) => handleCardDragOver(event, section)}
            ondragleave={(event) => handleCardDragLeave(event, section)}
            ondrop={(event) => handleCardDrop(event, section)}
            ondragend={handleCardDragEnd}
            oncontextmenu={(event) => handleSectionContextMenu(event, section)}
          >
            <button
              type="button"
              class={["bj-collection-poster", { "is-placeholder": !hasCover }]}
              onclick={() => {
                if (!draggedSectionId) onOpenCollection?.(section);
              }}
            >
              {#if hasCover}
                <img
                  src={section.image}
                  alt={section.name}
                  loading="lazy"
                  draggable="false"
                  onerror={() => failedImages.add(section.image)}
                />
              {:else}
                <span class="bj-poster-placeholder" aria-hidden="true">
                  <i class="fa-solid fa-book-journal-whills"></i>
                </span>
              {/if}

              <span class="bj-poster-scrim" aria-hidden="true"></span>

              {#if section.isHidden || section.pinned || section.isLocked}
                <span class="bj-card-badges">
                  {#if section.isHidden}
                    <span
                      class="bj-status-badge"
                      aria-label={localize("BESTIARY.HiddenFromPlayers")}
                      data-tooltip={localize("BESTIARY.HiddenFromPlayers")}
                    >
                      <i class="fa-solid fa-eye-slash" aria-hidden="true"></i>
                    </span>
                  {/if}
                  {#if section.pinned || section.isLocked}
                    <span
                      class="bj-status-badge"
                      aria-label={localize("BESTIARY.Lock.Locked")}
                      data-tooltip={localize("BESTIARY.Lock.Locked")}
                    >
                      <i class="fa-solid fa-thumbtack" aria-hidden="true"></i>
                    </span>
                  {/if}
                </span>
              {/if}

              <span class="bj-card-overlay">
                <span class="bj-poster-title">
                  {#each titleParts as part, idx (idx)}{part}{#if idx < titleParts.length - 1}<wbr />{/if}{/each}
                </span>
                <span class="bj-card-meta-row">
                  <span class="bj-card-subtitle">{meta.badgeText} · {meta.subtitle}</span>
                  <span class="bj-card-percent">{meta.percent}%</span>
                </span>
                <span class="bj-progress-track" aria-hidden="true">
                  <span
                    class="bj-progress-fill"
                    style:width={`${meta.percent}%`}
                    style:background-color={meta.color}
                  ></span>
                </span>
              </span>
            </button>
          </article>
        {/each}

        {#if isGM && !normalizedQuery && activeFilterCount === 0}
          <button
            type="button"
            class="bj-collection-card bj-collection-create"
            data-action="createSection"
          >
            <span class="bj-create-icon" aria-hidden="true">
              <i class="fa-solid fa-folder-plus"></i>
            </span>
            <strong>{localize("BESTIARY.NewCollection")}</strong>
            <span>{localize("BESTIARY.CreateCollectionHint")}</span>
          </button>
        {/if}
      </section>
    {:else if sections.length === 0}
      <div class="bj-home-empty">
        <i class="fa-solid fa-book-open" aria-hidden="true"></i>
        <p>{localize("BESTIARY.NoSections")}</p>
        {#if isGM}
          <span class="bj-empty-hint">{localize("BESTIARY.CreateCollectionHint")}</span>
          <button type="button" class="bj-home-pill-btn is-active" data-action="createSection">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            <span>{localize("BESTIARY.NewCollection")}</span>
          </button>
        {/if}
      </div>
    {:else}
      <div class="bj-home-empty">
        <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
        <p>{localize("BESTIARY.Home.NoMatchingCollections")}</p>
        <span class="bj-empty-hint">{localize("BESTIARY.Home.NoMatchingHint")}</span>
        <button type="button" class="bj-home-pill-btn" onclick={resetAll}>
          <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
          <span>{localize("BESTIARY.Reset")}</span>
        </button>
      </div>
    {/if}
  </main>
</div>

<style>
  .bj-home-shell {
    position: relative;
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    height: 100%;
    min-height: 0;
    color: var(--bj-text);
    font-family: var(--suite-font-body, "Bestiary Onest", system-ui, sans-serif);
    background: transparent;
    overflow: hidden;
  }

  /* ── Main Scroll & Integrated Header ── */

  .bj-home-scroll {
    position: relative;
    z-index: 1;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 28px 34px 40px;
    scrollbar-width: thin;
  }

  .bj-home-hero {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px 24px;
    flex-wrap: wrap;
    margin-bottom: 20px;
  }

  .bj-home-heading {
    min-width: 0;
  }

  .bj-home-eyebrow {
    margin: 0 0 8px;
    color: var(--bj-eyebrow);
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.12em;
    line-height: 1.2;
  }

  .bj-home-title {
    margin: 0;
    color: var(--bj-text);
    font-family: var(--suite-font-display, "Bestiary Unbounded", sans-serif);
    font-size: 1.85rem;
    font-weight: 700;
    letter-spacing: -0.025em;
    line-height: 1.12;
  }

  .bj-home-controls {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .bj-home-search {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    width: 196px;
    height: 32px;
    padding: 0 11px;
    border: 1px solid var(--bj-hairline-strong);
    border-radius: 8px;
    background: var(--bj-control-bg);
    color: var(--bj-muted);
    transition:
      border-color 140ms ease,
      background-color 140ms ease;
  }

  .bj-home-search:focus-within {
    border-color: var(--bj-focus-border);
    background: var(--bj-control-hover);
  }

  .bj-search-kbd {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 4px;
    border: 1px solid var(--bj-hairline-strong);
    border-radius: 4px;
    background: var(--bj-control-bg);
    color: var(--bj-muted);
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.65rem;
    line-height: 1;
    transition: opacity 90ms ease;
  }

  .bj-home-search:focus-within .bj-search-kbd {
    opacity: 0;
  }

  .bj-home-search > i {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.74rem;
    line-height: 1;
    opacity: 0.8;
  }

  .bj-home-search input {
    appearance: none;
    width: 100%;
    min-width: 0;
    height: 100%;
    margin: 0;
    padding: 0;
    border: 0 !important;
    background: transparent !important;
    box-shadow: none !important;
    color: var(--bj-text);
    font-family: inherit;
    font-size: 0.8rem;
    font-weight: 400;
    line-height: 1;
    outline: none;
  }

  .bj-home-search input::placeholder {
    color: var(--bj-muted);
    opacity: 1;
  }

  .bj-home-search-clear {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--bj-muted);
    cursor: pointer;
  }

  .bj-home-search-clear:hover {
    color: var(--bj-text);
    background: var(--bj-control-hover);
  }

  .bj-home-search-clear:focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 1px;
  }

  .bj-home-search-clear:active {
    transform: scale(0.95);
  }

  .bj-home-pill-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    height: 32px;
    padding: 0 12px;
    border: 1px solid var(--bj-hairline-strong);
    border-radius: 8px;
    background: var(--bj-control-bg);
    color: var(--bj-text);
    font-family: inherit;
    font-size: 0.8rem;
    font-weight: 500;
    line-height: 1;
    cursor: pointer;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      transform 80ms ease;
  }

  .bj-home-pill-btn > i {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.74rem;
    line-height: 1;
    color: var(--bj-muted);
  }

  .bj-home-pill-btn > span:not(.bj-filter-badge) {
    display: inline-block;
    line-height: 1;
  }

  .bj-home-pill-btn:hover {
    background: var(--bj-control-hover);
  }

  .bj-home-pill-btn:focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 2px;
  }

  .bj-home-pill-btn:active {
    transform: scale(0.98);
  }

  .bj-home-pill-btn.is-active {
    background: var(--bj-elevated);
    border-color: var(--bj-focus-border);
  }

  .bj-home-pill-btn.is-active > i {
    color: var(--bj-text);
  }

  .bj-home-pill-btn > .bj-filter-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border: 1px solid var(--bj-hairline-strong);
    border-radius: 999px;
    background: var(--bj-control-hover);
    color: var(--bj-text);
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.68rem;
    font-weight: 600;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  /* ── Single-Row Editorial Filter Bar ── */

  .bj-filters-panel {
    position: relative;
    z-index: 10;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    padding: 8px 12px;
    margin-bottom: 22px;
    border: 1px solid var(--bj-hairline);
    border-radius: 10px;
    background: var(--bj-surface);
  }

  .bj-filter-group {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .bj-filter-group + .bj-filter-group:not(.bj-filter-sort-group) {
    padding-left: 12px;
    border-left: 1px solid var(--bj-hairline);
  }

  .bj-filter-label {
    display: inline-flex;
    align-items: center;
    font-size: 0.66rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    line-height: 1;
    text-transform: uppercase;
    color: var(--bj-muted);
    white-space: nowrap;
  }

  .bj-segmented {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 3px;
    border: 1px solid var(--bj-hairline);
    border-radius: 8px;
    background: var(--bj-sunken);
  }

  .bj-segmented-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 24px;
    padding: 0 9px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--bj-muted);
    font-family: inherit;
    font-size: 0.75rem;
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color 120ms ease,
      color 120ms ease,
      transform 80ms ease;
  }

  .bj-segmented-btn:hover {
    color: var(--bj-text);
  }

  .bj-segmented-btn:focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 1px;
  }

  .bj-segmented-btn:active {
    transform: scale(0.98);
  }

  .bj-segmented-btn.is-active {
    background: var(--bj-elevated);
    color: var(--bj-text);
    box-shadow: 0 1px 0 rgb(255 255 255 / 5%) inset;
  }

  .bj-filter-pills {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
  }

  .bj-filter-chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 28px;
    padding: 0 10px;
    border: 1px solid transparent;
    border-radius: 7px;
    background: transparent;
    color: var(--bj-muted);
    font-family: inherit;
    font-size: 0.75rem;
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color 120ms ease,
      border-color 120ms ease,
      color 120ms ease,
      transform 80ms ease;
  }

  .bj-filter-chip > i {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.68rem;
    line-height: 1;
  }

  .bj-filter-chip > span,
  .bj-segmented-btn > span {
    display: inline-block;
    line-height: 1;
  }

  .bj-filter-chip:hover {
    color: var(--bj-text);
    background: var(--bj-control-hover);
  }

  .bj-filter-chip:focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 1px;
  }

  .bj-filter-chip:active {
    transform: scale(0.98);
  }

  .bj-filter-chip.is-active {
    color: var(--bj-text);
    background: var(--bj-elevated);
    border-color: var(--bj-focus-border);
    box-shadow: 0 1px 0 rgb(255 255 255 / 6%) inset;
  }

  .bj-filter-chip.is-active::before {
    content: "";
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
    flex: 0 0 auto;
  }

  .bj-filter-sort-group {
    margin-left: auto;
  }

  .bj-filter-sort {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .bj-filter-reset {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 auto;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 7px;
    background: transparent;
    color: var(--bj-muted);
    font-family: inherit;
    font-size: 0.72rem;
    line-height: 1;
    cursor: pointer;
    transition:
      opacity 120ms ease,
      color 120ms ease,
      background-color 120ms ease,
      border-color 120ms ease,
      transform 80ms ease;
  }

  .bj-filter-reset:disabled {
    opacity: 0.25;
    cursor: default;
    pointer-events: none;
  }

  .bj-filter-reset:hover:not(:disabled) {
    color: var(--bj-text);
    background: var(--bj-control-hover);
    border-color: var(--bj-hairline-strong);
  }

  .bj-filter-reset:focus-visible:not(:disabled) {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 1px;
  }

  .bj-filter-reset:active:not(:disabled) {
    transform: scale(0.95);
  }

  /* ── Collections Poster Grid ── */

  .bj-home-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr));
    gap: 28px 22px;
  }

  .bj-collection-card {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .bj-collection-card.is-reorderable {
    cursor: grab;
  }

  .bj-collection-card.is-dragging {
    opacity: 0.4;
    cursor: grabbing;
  }

  .bj-collection-card.is-drop-before::before,
  .bj-collection-card.is-drop-after::after {
    content: "";
    position: absolute;
    top: 8px;
    bottom: 8px;
    width: 3px;
    border-radius: 999px;
    background: var(--bj-text);
    box-shadow: 0 0 12px var(--bj-focus-border);
    pointer-events: none;
    z-index: 6;
  }

  .bj-collection-card.is-drop-before::before {
    left: -13px;
  }

  .bj-collection-card.is-drop-after::after {
    right: -13px;
  }

  .bj-collection-card.is-hidden-entry .bj-collection-poster {
    opacity: 0.76;
  }

  .bj-collection-poster {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 3 / 4.25;
    margin: 0;
    padding: 0;
    text-align: left;
    font: inherit;
    color: inherit;
    border-radius: 14px;
    border: 1px solid var(--bj-hairline-strong);
    background: #131620;
    box-shadow: var(--bj-poster-shadow);
    overflow: hidden;
    cursor: pointer;
    transition:
      transform 180ms cubic-bezier(0.16, 1, 0.3, 1),
      border-color 180ms ease,
      box-shadow 180ms ease;
  }

  .bj-collection-card.is-reorderable .bj-collection-poster {
    cursor: grab;
  }

  .bj-collection-poster:focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 2px;
  }

  .bj-collection-poster::after {
    content: "";
    position: absolute;
    inset: 8px;
    border-radius: 9px;
    border: 1px solid var(--bj-inner-frame);
    pointer-events: none;
    z-index: 2;
  }

  .bj-collection-card:hover .bj-collection-poster {
    transform: translateY(-3px);
    border-color: var(--bj-focus-border);
    box-shadow: var(--bj-poster-shadow-hover);
  }

  .bj-collection-poster > img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center;
    display: block;
    border: 0;
  }

  .bj-poster-placeholder {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    color: var(--bj-muted);
    font-size: 2rem;
    opacity: 0.45;
  }

  .bj-poster-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to top,
      rgb(8 10 15 / 96%) 0%,
      rgb(8 10 15 / 78%) 26%,
      rgb(8 10 15 / 22%) 52%,
      transparent 76%
    );
    pointer-events: none;
    z-index: 1;
  }

  .bj-card-badges {
    position: absolute;
    top: 14px;
    right: 14px;
    z-index: 3;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .bj-status-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 999px;
    border: 1px solid rgb(242 236 224 / 20%);
    background: rgb(11 13 18 / 78%);
    color: #e4e0d8;
    font-size: 0.7rem;
  }

  .bj-card-overlay {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 3;
    display: grid;
    gap: 5px;
    padding: 18px 18px 16px;
    pointer-events: none;
  }

  .bj-poster-title {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    margin: 0;
    color: #f0ede6;
    font-family: var(--suite-font-display, "Bestiary Unbounded", sans-serif);
    font-size: 0.96rem;
    font-weight: 600;
    letter-spacing: -0.015em;
    line-height: 1.24;
    text-shadow: 0 1px 10px rgb(0 0 0 / 55%);
  }

  .bj-card-meta-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    font-size: 0.73rem;
    color: rgb(240 237 230 / 78%);
    font-variant-numeric: tabular-nums;
  }

  .bj-card-subtitle {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-card-percent {
    flex: 0 0 auto;
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.74rem;
    font-weight: 500;
    color: rgb(240 237 230 / 88%);
  }

  .bj-progress-track {
    display: block;
    height: 2px;
    margin-top: 3px;
    border-radius: 999px;
    background: var(--bj-track-bg);
    overflow: hidden;
  }

  .bj-progress-fill {
    display: block;
    height: 100%;
    border-radius: inherit;
  }

  /* ── Create Collection Poster Card ── */

  .bj-collection-create {
    position: relative;
    aspect-ratio: 3 / 4.25;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 10px;
    padding: 24px;
    border: 1px dashed var(--bj-hairline);
    border-radius: 14px;
    background: var(--bj-control-bg);
    color: var(--bj-muted);
    font-family: inherit;
    text-align: center;
    cursor: pointer;
    transition:
      transform 180ms cubic-bezier(0.16, 1, 0.3, 1),
      border-color 180ms ease,
      background-color 180ms ease,
      color 180ms ease;
  }

  .bj-collection-create::after {
    content: "";
    position: absolute;
    inset: 8px;
    border-radius: 9px;
    border: 1px solid rgb(242 236 224 / 4%);
    pointer-events: none;
  }

  .bj-collection-create:hover {
    transform: translateY(-3px);
    border-color: var(--bj-hairline-strong);
    background: var(--bj-control-hover);
    color: var(--bj-text);
  }

  .bj-collection-create:focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 2px;
  }

  .bj-collection-create:active {
    transform: translateY(-1px) scale(0.99);
  }

  .bj-create-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: 10px;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-surface);
    color: var(--bj-text);
    font-size: 0.96rem;
  }

  .bj-collection-create strong {
    font-family: var(--suite-font-display, "Bestiary Unbounded", sans-serif);
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--bj-text);
    line-height: 1.25;
  }

  .bj-collection-create span:last-child {
    font-size: 0.75rem;
    line-height: 1.4;
    max-width: 24ch;
    text-wrap: balance;
  }

  /* ── Empty State ── */

  .bj-home-empty {
    display: grid;
    justify-items: center;
    gap: 12px;
    padding: 64px 24px;
    border: 1px dashed var(--bj-hairline-strong);
    border-radius: 14px;
    color: var(--bj-muted);
    text-align: center;
  }

  .bj-home-empty i {
    font-size: 1.5rem;
    opacity: 0.7;
  }

  .bj-home-empty p {
    margin: 0;
    color: var(--bj-text);
    font-size: 0.88rem;
    font-weight: 500;
  }

  .bj-empty-hint {
    max-width: 38ch;
    color: var(--bj-muted);
    font-size: 0.78rem;
    line-height: 1.45;
    text-wrap: balance;
  }

  @container bestiary-window (max-width: 1080px) {
    .bj-filter-group + .bj-filter-group:not(.bj-filter-sort-group) {
      padding-left: 0;
      border-left: 0;
    }

    .bj-filter-sort-group {
      margin-left: 0;
    }
  }

  @container bestiary-window (max-width: 720px) {
    .bj-home-scroll {
      padding: 20px 18px 28px;
    }

    .bj-home-controls {
      width: 100%;
    }

    .bj-home-search {
      flex: 1 1 0;
      width: auto;
    }
  }
</style>
