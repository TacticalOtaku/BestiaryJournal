<script>
  import { untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import gsap from "gsap";
  import { splitDisplayName } from "../../../scripts/core/display-names.js";
  import { UNIDENTIFIED_ID } from "../../../scripts/ui/creature-rows.js";
  import { formatCount, localize } from "../../../scripts/foundry/foundry-runtime.js";
  import {
    animateViewPanel,
    MOTION_SPEC,
    resolveMotionLevel,
  } from "../../motion/motion-language.js";
  import { extractCoverGlowColor, loadCoverGlowColor } from "../home/ambient-color.js";
  import SortSelect from "../shared/SortSelect.svelte";

  let {
    collection = null,
    isGM = false,
    app = null,
    onBack = null,
    onAmbientChange = null,
  } = $props();

  let rootEl = $state(null);
  let innerStageEl = $state(null);
  let searchInput = $state(null);
  let filtersEl = $state(null);

  let activeFamilyId = $state(null);
  let familyNavDir = "forward";
  let prevFamilyKey = null;

  let searchQuery = $state("");
  let filtersOpen = $state(false);
  let progressFilter = $state("all");
  let onlyHidden = $state(false);
  let sortMode = $state("name-asc");

  let dropTargetFamilyId = $state(null);
  let rootDropActive = $state(false);

  const failedImages = new SvelteSet();

  const customFamilies = $derived(
    (collection?.groups ?? []).filter((group) => !group.isSystemGroup),
  );

  const activeFamily = $derived(
    customFamilies.find((group) => group.id === activeFamilyId) ?? null,
  );

  const unassignedCreatures = $derived(
    (collection?.groups ?? [])
      .filter((group) => group.isSystemGroup)
      .flatMap((group) => group.creatures ?? []),
  );

  const normalizedQuery = $derived(searchQuery.trim().toLocaleLowerCase());

  const activeFilterCount = $derived(
    Number(progressFilter !== "all") + Number(isGM && onlyHidden),
  );

  const isFiltered = $derived(Boolean(normalizedQuery || activeFilterCount > 0));
  const hasAnyRefinement = $derived(activeFilterCount > 0 || sortMode !== "name-asc");

  const sortOptions = $derived([
    { value: "name-asc", label: localize("BESTIARY.SortNameAsc") },
    { value: "name-desc", label: localize("BESTIARY.SortNameDesc") },
    ...(activeFamily || !customFamilies.length || unassignedCreatures.length
      ? [
          { value: "cr-desc", label: localize("BESTIARY.SortCRDesc") },
          { value: "cr-asc", label: localize("BESTIARY.SortCRAsc") },
        ]
      : []),
    { value: "progress-desc", label: localize("BESTIARY.Home.SortProgressDesc") },
  ]);

  function familyPercent(family) {
    const known = Number(family.progress?.known ?? 0);
    const total = Number(family.progress?.total ?? 0);
    return total > 0 ? Math.round((known / total) * 100) : 0;
  }

  function creatureStatus(creature) {
    const tier = creature.progressTier;
    if (tier === null || tier === undefined || tier <= 0) return "unstudied";
    const pct = Number(creature.tierBadge?.percent ?? 0);
    if (pct >= 100) return "complete";
    return "in-progress";
  }

  function matchesProgress(pctOrStatus, isCreature = false) {
    if (progressFilter === "all") return true;
    if (isCreature) return pctOrStatus === progressFilter;
    if (progressFilter === "unstudied") return pctOrStatus === 0;
    if (progressFilter === "in-progress") return pctOrStatus > 0 && pctOrStatus < 100;
    if (progressFilter === "complete") return pctOrStatus >= 100;
    return true;
  }

  function filterCreatureList(list) {
    const filtered = list.filter((creature) => {
      if (normalizedQuery) {
        const hay = `${creature.searchText ?? ""} ${creature.name ?? ""}`.toLocaleLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      if (!matchesProgress(creatureStatus(creature), true)) return false;
      if (isGM && onlyHidden && !creature.isHidden) return false;
      return true;
    });

    return filtered.toSorted((a, b) => {
      if (sortMode === "name-desc") return b.name.localeCompare(a.name);
      if (sortMode === "cr-desc") {
        return (Number(b.cr) || -1) - (Number(a.cr) || -1) || a.name.localeCompare(b.name);
      }
      if (sortMode === "cr-asc") {
        return (Number(a.cr) || 999) - (Number(b.cr) || 999) || a.name.localeCompare(b.name);
      }
      if (sortMode === "progress-desc") {
        return (Number(b.progressTier) || 0) - (Number(a.progressTier) || 0) || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });
  }

  const filteredFamilies = $derived.by(() => {
    const filtered = customFamilies.filter((family) => {
      if (normalizedQuery) {
        const familyMatch = family.name.toLocaleLowerCase().includes(normalizedQuery);
        const childMatch = (family.creatures ?? []).some((creature) =>
          `${creature.searchText ?? ""} ${creature.name ?? ""}`
            .toLocaleLowerCase()
            .includes(normalizedQuery),
        );
        if (!familyMatch && !childMatch) return false;
      }
      if (!matchesProgress(familyPercent(family), false)) return false;
      if (isGM && onlyHidden && !family.hidden) return false;
      return true;
    });

    return filtered.toSorted((a, b) => {
      if (sortMode === "name-desc") return b.name.localeCompare(a.name);
      if (sortMode === "progress-desc") {
        return familyPercent(b) - familyPercent(a) || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });
  });

  const filteredUnassigned = $derived(filterCreatureList(unassignedCreatures));
  const filteredFamilyCreatures = $derived(
    activeFamily ? filterCreatureList(activeFamily.creatures ?? []) : [],
  );

  const eyebrowLabel = $derived.by(() => {
    if (!collection || collection.missing) return "";
    if (activeFamily) {
      const total = activeFamily.creatures?.length ?? 0;
      if (isFiltered) {
        return game.i18n
          .format("BESTIARY.Home.FilteredCount", {
            shown: filteredFamilyCreatures.length,
            total,
          })
          .toLocaleUpperCase();
      }
      const countText = formatCount("BESTIARY.Count.Creatures", total);
      return (
        activeFamily.progress?.label ? `${countText} · ${activeFamily.progress.label}` : countText
      ).toLocaleUpperCase();
    }

    if (isFiltered) {
      const totalItems = customFamilies.length + unassignedCreatures.length;
      const shownItems = filteredFamilies.length + filteredUnassigned.length;
      return game.i18n
        .format("BESTIARY.Home.FilteredCount", { shown: shownItems, total: totalItems })
        .toLocaleUpperCase();
    }

    const parts = [];
    if (customFamilies.length) parts.push(formatCount("BESTIARY.Count.Families", customFamilies.length));
    parts.push(collection.summaryCountLabel || formatCount("BESTIARY.Count.Creatures", collection.creatures?.length ?? 0));
    if (collection.progressLabel) parts.push(collection.progressLabel);
    return parts.join(" · ").toLocaleUpperCase();
  });

  function familyMeta(family) {
    const known = Number(family.progress?.known ?? 0);
    const total = Number(family.progress?.total ?? 0);
    const percent = total > 0 ? Math.round((known / total) * 100) : 0;

    let color = "var(--bj-bar-low)";
    if (percent >= 100) color = "var(--bj-bar-complete)";
    else if (percent >= 50) color = "var(--bj-bar-high)";
    else if (percent >= 25) color = "var(--bj-bar-mid)";

    const subtitle =
      total > 0
        ? game.i18n.format("BESTIARY.Home.StudiedOf", { known, total })
        : formatCount("BESTIARY.Count.Creatures", family.creatures?.length ?? 0);

    return { percent, color, subtitle };
  }

  function applyCoverGlow(src) {
    if (!src) {
      onAmbientChange?.(null);
      return;
    }
    loadCoverGlowColor(src).then((color) => {
      onAmbientChange?.(color);
    });
  }

  function openFamily(family) {
    familyNavDir = "forward";
    activeFamilyId = family.id;
    applyCoverGlow(family.image || collection?.sectionImage);
  }

  function closeFamily() {
    familyNavDir = "back";
    activeFamilyId = null;
    applyCoverGlow(collection?.sectionImage);
  }

  function handleFamilyHoverEnter(event, family) {
    const img = event.currentTarget?.querySelector?.(".bj-collection-poster > img");
    const color = extractCoverGlowColor(img, family.image);
    if (color) onAmbientChange?.(color);
  }

  function handleFamilyHoverLeave() {
    applyCoverGlow(collection?.sectionImage);
  }

  function resetFilters() {
    progressFilter = "all";
    onlyHidden = false;
    sortMode = "name-asc";
  }

  function resetAll() {
    searchQuery = "";
    resetFilters();
  }

  function handleOpenMoreMenu(event) {
    if (!isGM) return;
    const target = event.currentTarget;
    const rect = target.getBoundingClientRect();
    const menuEvent = {
      target,
      currentTarget: target,
      clientX: rect.right - 200,
      clientY: rect.bottom + 6,
    };
    if (activeFamily) {
      app?._collection?.showFamilyMenu?.(menuEvent, activeFamily.id, { includeImport: false });
    } else {
      app?._collection?.showCollectionMenu?.(menuEvent, { includeBoard: false });
    }
  }

  function handleCreatureDragStart(event, creature) {
    if (!event.dataTransfer) return;
    event.dataTransfer.effectAllowed = "copyMove";
    event.dataTransfer.setData(
      "text/plain",
      JSON.stringify({
        type: "Actor",
        uuid: creature.uuid,
        bestiarySource: collection?.sectionId,
      }),
    );
  }

  function handleFamilyDrop(event, familyId) {
    if (!isGM) return;
    event.preventDefault();
    event.stopPropagation();
    dropTargetFamilyId = null;
    rootDropActive = false;
    app?._collection?._onDrop?.(event, familyId, true);
  }

  function handleWorkspaceDragOver(event) {
    if (!isGM) return;
    if (dropTargetFamilyId) return;
    event.preventDefault();
    rootDropActive = true;
  }

  function handleWorkspaceDragLeave(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      rootDropActive = false;
    }
  }

  function handleWorkspaceDrop(event) {
    if (!isGM) return;
    event.preventDefault();
    rootDropActive = false;
    dropTargetFamilyId = null;
    app?._collection?._onDrop?.(event, activeFamily ? activeFamily.id : null, Boolean(activeFamily));
  }

  function handleWindowKeydown(event) {
    if (!app?.element?.contains(document.activeElement) && document.activeElement !== document.body) {
      return;
    }
    const tag = document.activeElement?.tagName;
    if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(tag)) {
      event.preventDefault();
      searchInput?.focus();
    } else if (event.key === "Escape") {
      if (searchQuery) {
        event.preventDefault();
        event.stopPropagation();
        searchQuery = "";
        searchInput?.focus();
      } else if (filtersOpen) {
        event.preventDefault();
        event.stopPropagation();
        filtersOpen = false;
      }
    }
  }

  $effect(() => {
    if (!filtersOpen || !filtersEl) return;
    return animateViewPanel(filtersEl, filtersEl);
  });

  $effect(() => {
    const imgSrc = activeFamily ? activeFamily.image || collection?.sectionImage : collection?.sectionImage;
    untrack(() => applyCoverGlow(imgSrc));
  });

  $effect(() => {
    const familyKey = activeFamily ? `family:${activeFamily.id}` : "collection";
    const node = innerStageEl;
    if (!node) return;
    if (prevFamilyKey === null) {
      prevFamilyKey = familyKey;
      return;
    }
    if (prevFamilyKey === familyKey) return;
    prevFamilyKey = familyKey;

    const dir = untrack(() => familyNavDir);
    const level = resolveMotionLevel(rootEl);
    if (level === "off") return;

    if (level === "reduced") {
      gsap.fromTo(
        node,
        { autoAlpha: 0 },
        {
          autoAlpha: 1,
          duration: MOTION_SPEC.duration.micro,
          ease: MOTION_SPEC.easeOut,
          clearProps: "opacity,visibility",
        },
      );
      return;
    }

    gsap.fromTo(
      node,
      { autoAlpha: 0, x: dir === "forward" ? 16 : -16 },
      {
        autoAlpha: 1,
        x: 0,
        duration: 0.22,
        ease: MOTION_SPEC.easeOut,
        clearProps: "transform,opacity,visibility",
      },
    );
  });
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#snippet creatureCard(creature)}
  {@const hasPortrait = Boolean(creature.image?.src && !failedImages.has(creature.image.src))}
  {@const titleParts = splitDisplayName(creature.name)}
  <article
    class={["bj-creature-card", { "is-hidden-entry": creature.isHidden }]}
    data-uuid={creature.uuid}
    data-hidden={String(creature.isHidden)}
    data-locked={String(creature.isLocked)}
    data-family-id={creature.familyId === UNIDENTIFIED_ID ? UNIDENTIFIED_ID : creature.familyId}
    draggable={isGM || creature.knowsName}
    ondragstart={(event) => handleCreatureDragStart(event, creature)}
    oncontextmenu={(event) => {
      if (!isGM) return;
      event.preventDefault();
      app?._collection?.showCreatureMenu?.(event, event.currentTarget);
    }}
  >
    <button
      type="button"
      class="bj-creature-hitarea"
      onclick={() => app?._collection?.openCreatureByUuid?.(creature.uuid)}
    >
      <span class={["bj-creature-thumb", { "is-silhouette": creature.image?.isSilhouette }]}>
        {#if hasPortrait}
          <img
            src={creature.image.src}
            alt={creature.name}
            style={creature.image?.isSilhouette ? undefined : creature.image?.imageStyle}
            loading="lazy"
            draggable="false"
            onerror={() => failedImages.add(creature.image.src)}
          />
        {:else}
          <span class="bj-thumb-fallback" aria-hidden="true">
            <i class="fa-solid fa-dragon"></i>
          </span>
        {/if}
        {#if creature.crFormatted}
          <span class="bj-cr-pill">{localize("BESTIARY.CRShort")} {creature.crFormatted}</span>
        {/if}
      </span>

      <span class="bj-creature-body">
        <span class="bj-creature-name">
          {#each titleParts as part, idx (idx)}{part}{#if idx < titleParts.length - 1}<wbr />{/if}{/each}
        </span>
        <span class="bj-creature-type">{creature.typeLabel}</span>
        <span class="bj-creature-tier">
          <span
            class="bj-tier-dot"
            style:background-color={creature.tierBadge?.color || "var(--bj-muted)"}
            aria-hidden="true"
          ></span>
          <span>{creature.tierBadge?.label ?? ""}</span>
        </span>
      </span>
    </button>

    <div class="bj-creature-actions">
      <button
        type="button"
        class={["bj-card-mini-btn", { "is-favorite": creature.isFavorite }]}
        data-action="toggleFavorite"
        data-tooltip={localize("BESTIARY.ToggleFavorite")}
        aria-label={localize("BESTIARY.ToggleFavorite")}
      >
        <i class={creature.isFavorite ? "fa-solid fa-star" : "fa-regular fa-star"} aria-hidden="true"></i>
      </button>
    </div>
  </article>
{/snippet}

<div
  bind:this={rootEl}
  class={["bj-collection-shell", { "is-drop-zone-active": rootDropActive }]}
  role="region"
  aria-label={activeFamily ? activeFamily.name : (collection?.sectionName ?? localize("BESTIARY.Collections"))}
  ondragover={handleWorkspaceDragOver}
  ondragleave={handleWorkspaceDragLeave}
  ondrop={handleWorkspaceDrop}
>
  <main class="bj-collection-scroll bestiary-scrollable">
    {#if !collection || collection.missing}
      <div class="bj-home-empty">
        <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
        <p>{localize("BESTIARY.Entry.Missing")}</p>
        <button type="button" class="bj-pill-btn" onclick={() => onBack?.()}>
          <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
          <span>{localize("BESTIARY.AllCollections")}</span>
        </button>
      </div>
    {:else}
      <div class="bj-nav-bar">
        {#if activeFamily}
          <button type="button" class="bj-back-btn" onclick={closeFamily}>
            <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
            <span>{collection.sectionName}</span>
          </button>
          <span class="bj-crumb-sep" aria-hidden="true">/</span>
          <span class="bj-crumb-current">{activeFamily.name}</span>
        {:else}
          <button type="button" class="bj-back-btn" onclick={() => onBack?.()}>
            <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
            <span>{localize("BESTIARY.Collections")}</span>
          </button>
        {/if}
      </div>

      <header class="bj-col-hero">
        <div class="bj-col-heading">
          <p class="bj-col-eyebrow" aria-live="polite">{eyebrowLabel}</p>
          <div class="bj-title-row">
            <h1 class="bj-col-title">{activeFamily ? activeFamily.name : collection.sectionName}</h1>
            {#if (activeFamily ? activeFamily.hidden : collection.sectionHidden)}
              <span
                class="bj-inline-badge"
                data-tooltip={localize("BESTIARY.HiddenFromPlayers")}
                aria-label={localize("BESTIARY.HiddenFromPlayers")}
              >
                <i class="fa-solid fa-eye-slash" aria-hidden="true"></i>
              </span>
            {/if}
            {#if collection.sectionLocked}
              <span
                class="bj-inline-badge"
                data-tooltip={localize("BESTIARY.Lock.Locked")}
                aria-label={localize("BESTIARY.Lock.Locked")}
              >
                <i class="fa-solid fa-lock" aria-hidden="true"></i>
              </span>
            {/if}
          </div>
        </div>

        <div class="bj-col-controls">
          <search class="bj-search-landmark">
            <label class="bj-search-box">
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
                  class="bj-search-clear"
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
            class={["bj-pill-btn", { "is-active": filtersOpen || activeFilterCount > 0 }]}
            aria-expanded={filtersOpen ? "true" : "false"}
            onclick={() => (filtersOpen = !filtersOpen)}
          >
            <i class="fa-solid fa-sliders" aria-hidden="true"></i>
            <span>{localize("BESTIARY.Filters")}</span>
            {#if activeFilterCount > 0}
              <span class="bj-filter-badge">{activeFilterCount}</span>
            {/if}
          </button>

          {#if isGM}
            <button
              type="button"
              class="bj-pill-btn"
              data-tooltip={localize("BESTIARY.Import.Title")}
              onclick={() => app?._collection?.openBulkImport?.(activeFamily?.id ?? "")}
            >
              <i class="fa-solid fa-layer-group" aria-hidden="true"></i>
              <span>{localize("BESTIARY.Import.Title")}</span>
            </button>

            <button
              type="button"
              class="bj-pill-btn"
              data-action="openKnowledgeBoard"
              data-tooltip={localize("BESTIARY.Board.Title")}
            >
              <i class="fa-solid fa-table-cells" aria-hidden="true"></i>
              <span>{localize("BESTIARY.Board.Short")}</span>
            </button>

            <button
              type="button"
              class="bj-icon-btn"
              data-tooltip={localize("BESTIARY.Actions")}
              aria-label={localize("BESTIARY.Actions")}
              onclick={handleOpenMoreMenu}
            >
              <i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
            </button>
          {/if}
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

          {#if isGM}
            <div class="bj-filter-group">
              <button
                type="button"
                class={["bj-filter-chip", { "is-active": onlyHidden }]}
                aria-pressed={onlyHidden ? "true" : "false"}
                onclick={() => (onlyHidden = !onlyHidden)}
              >
                <i class="fa-solid fa-eye-slash" aria-hidden="true"></i>
                <span>{localize("BESTIARY.Home.FilterHidden")}</span>
              </button>
            </div>
          {/if}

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

      <div bind:this={innerStageEl} class="bj-inner-stage">
        {#if activeFamily}
          {#if (activeFamily.creatures?.length ?? 0) === 0}
            <div class="bj-home-empty">
              <i class="fa-solid fa-dragon" aria-hidden="true"></i>
              <p>{localize("BESTIARY.Families.Empty")}</p>
              {#if isGM}
                <span class="bj-empty-hint">{localize("BESTIARY.DropHint")}</span>
                <button
                  type="button"
                  class="bj-pill-btn is-active"
                  onclick={() => app?._collection?.openBulkImport?.(activeFamily.id)}
                >
                  <i class="fa-solid fa-layer-group" aria-hidden="true"></i>
                  <span>{localize("BESTIARY.Import.Title")}</span>
                </button>
              {/if}
            </div>
          {:else if filteredFamilyCreatures.length === 0}
            <div class="bj-home-empty">
              <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
              <p>{localize("BESTIARY.NoMatchingCreatures")}</p>
              <span class="bj-empty-hint">{localize("BESTIARY.Home.NoMatchingHint")}</span>
              <button type="button" class="bj-pill-btn" onclick={resetAll}>
                <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
                <span>{localize("BESTIARY.Reset")}</span>
              </button>
            </div>
          {:else}
            <section class="bj-creature-grid" aria-label={activeFamily.name}>
              {#each filteredFamilyCreatures as creature (creature.uuid)}
                {@render creatureCard(creature)}
              {/each}
            </section>
          {/if}
        {:else}
          {@const showFamiliesBlock = filteredFamilies.length > 0 || (isGM && !isFiltered)}
          {@const showCreaturesBlock = filteredUnassigned.length > 0}

          {#if !showFamiliesBlock && !showCreaturesBlock}
            {#if customFamilies.length === 0 && unassignedCreatures.length === 0}
              <div class="bj-home-empty">
                <i class="fa-solid fa-book-open" aria-hidden="true"></i>
                <p>{localize("BESTIARY.NoCreatures")}</p>
                {#if isGM}
                  <span class="bj-empty-hint">{localize("BESTIARY.DropHint")}</span>
                  <div class="bj-empty-actions">
                    <button
                      type="button"
                      class="bj-pill-btn is-active"
                      onclick={() => app?._collection?.createFamily?.()}
                    >
                      <i class="fa-solid fa-folder-plus" aria-hidden="true"></i>
                      <span>{localize("BESTIARY.Families.Create")}</span>
                    </button>
                    <button
                      type="button"
                      class="bj-pill-btn"
                      onclick={() => app?._collection?.openBulkImport?.("")}
                    >
                      <i class="fa-solid fa-layer-group" aria-hidden="true"></i>
                      <span>{localize("BESTIARY.Import.Title")}</span>
                    </button>
                  </div>
                {/if}
              </div>
            {:else}
              <div class="bj-home-empty">
                <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
                <p>{localize("BESTIARY.NoMatchingCreatures")}</p>
                <span class="bj-empty-hint">{localize("BESTIARY.Home.NoMatchingHint")}</span>
                <button type="button" class="bj-pill-btn" onclick={resetAll}>
                  <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
                  <span>{localize("BESTIARY.Reset")}</span>
                </button>
              </div>
            {/if}
          {:else}
            {#if showFamiliesBlock}
              <section class="bj-col-section" aria-label={localize("BESTIARY.Families.ViewFamilies")}>
                <div class="bj-section-head">
                  <h2>{localize("BESTIARY.Families.ViewFamilies")}</h2>
                  <span>{filteredFamilies.length}</span>
                </div>

                <div class="bj-poster-grid">
                  {#each filteredFamilies as family (family.id)}
                    {@const meta = familyMeta(family)}
                    {@const hasCover = Boolean(family.image && !failedImages.has(family.image))}
                    {@const titleParts = splitDisplayName(family.name)}
                    <article
                      class={[
                        "bj-family-card",
                        {
                          "is-hidden-entry": family.hidden,
                          "is-drop-target": dropTargetFamilyId === family.id,
                        },
                      ]}
                      data-family-id={family.id}
                      onmouseenter={(event) => handleFamilyHoverEnter(event, family)}
                      onmouseleave={handleFamilyHoverLeave}
                      ondragover={(event) => {
                        if (!isGM) return;
                        event.preventDefault();
                        event.stopPropagation();
                        dropTargetFamilyId = family.id;
                      }}
                      ondragleave={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget) && dropTargetFamilyId === family.id) {
                          dropTargetFamilyId = null;
                        }
                      }}
                      ondrop={(event) => handleFamilyDrop(event, family.id)}
                      oncontextmenu={(event) => {
                        if (!isGM) return;
                        event.preventDefault();
                        app?._collection?.showFamilyMenu?.(event, family.id);
                      }}
                    >
                      <button
                        type="button"
                        class={["bj-collection-poster", { "is-placeholder": !hasCover }]}
                        onclick={() => openFamily(family)}
                      >
                        {#if hasCover}
                          <img
                            src={family.image}
                            alt={family.name}
                            loading="lazy"
                            draggable="false"
                            onerror={() => failedImages.add(family.image)}
                          />
                        {:else}
                          <span class="bj-poster-placeholder" aria-hidden="true">
                            <i class="fa-solid fa-layer-group"></i>
                          </span>
                        {/if}

                        <span class="bj-poster-scrim" aria-hidden="true"></span>

                        {#if family.hidden}
                          <span class="bj-card-badges">
                            <span
                              class="bj-status-badge"
                              aria-label={localize("BESTIARY.HiddenFromPlayers")}
                              data-tooltip={localize("BESTIARY.HiddenFromPlayers")}
                            >
                              <i class="fa-solid fa-eye-slash" aria-hidden="true"></i>
                            </span>
                          </span>
                        {/if}

                        <span class="bj-card-overlay">
                          <span class="bj-poster-title">
                            {#each titleParts as part, idx (idx)}{part}{#if idx < titleParts.length - 1}<wbr />{/if}{/each}
                          </span>
                          <span class="bj-card-meta-row">
                            <span class="bj-card-subtitle">{meta.subtitle}</span>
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

                  {#if isGM && !isFiltered}
                    <button
                      type="button"
                      class="bj-family-create"
                      onclick={() => app?._collection?.createFamily?.()}
                    >
                      <span class="bj-create-icon" aria-hidden="true">
                        <i class="fa-solid fa-folder-plus"></i>
                      </span>
                      <strong>{localize("BESTIARY.Families.Create")}</strong>
                      <span>{localize("BESTIARY.Families.Hint")}</span>
                    </button>
                  {/if}
                </div>
              </section>
            {/if}

            {#if showCreaturesBlock}
              <section
                class="bj-col-section"
                aria-label={customFamilies.length ? localize("BESTIARY.Families.Ungrouped") : localize("BESTIARY.Families.AllCreatures")}
              >
                {#if customFamilies.length > 0}
                  <div class="bj-section-head">
                    <h2>{localize("BESTIARY.Families.Ungrouped")}</h2>
                    <span>{filteredUnassigned.length}</span>
                  </div>
                {/if}

                <div class="bj-creature-grid">
                  {#each filteredUnassigned as creature (creature.uuid)}
                    {@render creatureCard(creature)}
                  {/each}
                </div>
              </section>
            {/if}
          {/if}
        {/if}
      </div>
    {/if}
  </main>
</div>

<style>
  .bj-collection-shell {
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

  .bj-collection-shell.is-drop-zone-active::after {
    content: "";
    position: absolute;
    inset: 10px;
    border-radius: 14px;
    border: 2px dashed var(--bj-focus-border);
    pointer-events: none;
    z-index: 20;
  }

  .bj-collection-scroll {
    position: relative;
    z-index: 1;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 22px 34px 40px;
    scrollbar-width: thin;
  }

  /* ── Breadcrumb Navigation ── */

  .bj-nav-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 14px;
    min-width: 0;
  }

  .bj-back-btn {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 28px;
    margin: 0;
    padding: 0 10px 0 8px;
    border: 1px solid var(--bj-hairline-strong);
    border-radius: 7px;
    background: var(--bj-control-bg);
    color: var(--bj-muted);
    font-family: inherit;
    font-size: 0.76rem;
    font-weight: 500;
    line-height: 1;
    cursor: pointer;
    transition:
      color 120ms ease,
      background-color 120ms ease,
      border-color 120ms ease,
      transform 80ms ease;
  }

  .bj-back-btn > i {
    font-size: 0.68rem;
  }

  .bj-back-btn:hover {
    color: var(--bj-text);
    background: var(--bj-control-hover);
  }

  .bj-back-btn:focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 2px;
  }

  .bj-back-btn:active {
    transform: scale(0.98);
  }

  .bj-crumb-sep {
    color: var(--bj-muted);
    opacity: 0.5;
    font-size: 0.78rem;
  }

  .bj-crumb-current {
    color: var(--bj-muted);
    font-size: 0.78rem;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* ── Hero Header ── */

  .bj-col-hero {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px 24px;
    flex-wrap: wrap;
    margin-bottom: 20px;
  }

  .bj-col-heading {
    min-width: 0;
  }

  .bj-col-eyebrow {
    margin: 0 0 8px;
    color: var(--bj-eyebrow);
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.12em;
    line-height: 1.2;
  }

  .bj-title-row {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .bj-col-title {
    margin: 0;
    color: var(--bj-text);
    font-family: var(--suite-font-display, "Bestiary Unbounded", sans-serif);
    font-size: 1.78rem;
    font-weight: 700;
    letter-spacing: -0.025em;
    line-height: 1.12;
  }

  .bj-inline-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    flex: 0 0 auto;
    border-radius: 999px;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-muted);
    font-size: 0.7rem;
  }

  .bj-col-controls {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .bj-search-box {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    width: 190px;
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

  .bj-search-box:focus-within {
    border-color: var(--bj-focus-border);
    background: var(--bj-control-hover);
  }

  .bj-search-box > i {
    flex: 0 0 auto;
    font-size: 0.74rem;
    line-height: 1;
    opacity: 0.8;
  }

  .bj-search-box input {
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
    line-height: 1;
    outline: none;
  }

  .bj-search-box input::placeholder {
    color: var(--bj-muted);
    opacity: 1;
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

  .bj-search-box:focus-within .bj-search-kbd {
    opacity: 0;
  }

  .bj-search-clear {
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

  .bj-search-clear:hover {
    color: var(--bj-text);
    background: var(--bj-control-hover);
  }

  .bj-pill-btn,
  .bj-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    height: 32px;
    margin: 0;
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

  .bj-pill-btn {
    padding: 0 12px;
  }

  .bj-icon-btn {
    width: 32px;
    padding: 0;
  }

  .bj-pill-btn > i,
  .bj-icon-btn > i {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.74rem;
    line-height: 1;
    color: var(--bj-muted);
  }

  .bj-pill-btn > span:not(.bj-filter-badge) {
    display: inline-block;
    line-height: 1;
  }

  .bj-pill-btn:hover,
  .bj-icon-btn:hover {
    background: var(--bj-control-hover);
  }

  .bj-pill-btn:focus-visible,
  .bj-icon-btn:focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 2px;
  }

  .bj-pill-btn:active,
  .bj-icon-btn:active {
    transform: scale(0.98);
  }

  .bj-pill-btn.is-active {
    background: var(--bj-elevated);
    border-color: var(--bj-focus-border);
  }

  .bj-pill-btn.is-active > i {
    color: var(--bj-text);
  }

  .bj-pill-btn > .bj-filter-badge {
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

  /* ── Single-Row Filter Bar ── */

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

  .bj-segmented-btn.is-active {
    background: var(--bj-elevated);
    color: var(--bj-text);
    box-shadow: 0 1px 0 rgb(255 255 255 / 5%) inset;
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
      color 120ms ease;
  }

  .bj-filter-chip:hover {
    color: var(--bj-text);
    background: var(--bj-control-hover);
  }

  .bj-filter-chip.is-active {
    color: var(--bj-text);
    background: var(--bj-elevated);
    border-color: var(--bj-focus-border);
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
    font-size: 0.72rem;
    cursor: pointer;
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

  /* ── Inner Stage & Sections ── */

  .bj-inner-stage {
    display: flex;
    flex-direction: column;
    gap: 28px;
  }

  .bj-col-section {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .bj-section-head {
    display: flex;
    align-items: baseline;
    gap: 10px;
  }

  .bj-section-head h2 {
    margin: 0;
    color: var(--bj-muted);
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .bj-section-head span {
    color: var(--bj-muted);
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.68rem;
    opacity: 0.72;
  }

  /* ── Family Poster Grid (matches Home) ── */

  .bj-poster-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr));
    gap: 24px 20px;
  }

  .bj-family-card {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .bj-family-card.is-hidden-entry .bj-collection-poster {
    opacity: 0.76;
  }

  .bj-family-card.is-drop-target .bj-collection-poster {
    border-color: var(--bj-text);
    box-shadow:
      0 0 0 2px var(--bj-focus-border),
      var(--bj-poster-shadow-hover);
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

  .bj-collection-poster::after {
    content: "";
    position: absolute;
    inset: 8px;
    border-radius: 9px;
    border: 1px solid var(--bj-inner-frame);
    pointer-events: none;
    z-index: 2;
  }

  .bj-family-card:hover .bj-collection-poster {
    transform: translateY(-3px);
    border-color: var(--bj-focus-border);
    box-shadow: var(--bj-poster-shadow-hover);
  }

  .bj-collection-poster:focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 2px;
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
    font-size: 1.9rem;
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
    font-size: 0.94rem;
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

  .bj-family-create {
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

  .bj-family-create:hover {
    transform: translateY(-3px);
    border-color: var(--bj-hairline-strong);
    background: var(--bj-control-hover);
    color: var(--bj-text);
  }

  .bj-family-create:focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 2px;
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

  .bj-family-create strong {
    font-family: var(--suite-font-display, "Bestiary Unbounded", sans-serif);
    font-size: 0.86rem;
    font-weight: 600;
    color: var(--bj-text);
    line-height: 1.25;
  }

  .bj-family-create span:last-child {
    font-size: 0.74rem;
    line-height: 1.4;
    max-width: 24ch;
    text-wrap: balance;
  }

  /* ── Ungrouped / Family Creatures Grid ── */

  .bj-creature-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr));
    gap: 16px;
  }

  .bj-creature-card {
    position: relative;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--bj-hairline);
    border-radius: 12px;
    background: var(--bj-surface);
    overflow: hidden;
    transition:
      transform 160ms cubic-bezier(0.16, 1, 0.3, 1),
      border-color 160ms ease,
      background-color 160ms ease;
  }

  .bj-creature-card:hover {
    transform: translateY(-2px);
    border-color: var(--bj-focus-border);
  }

  .bj-creature-card.is-hidden-entry {
    opacity: 0.74;
  }

  .bj-creature-hitarea {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .bj-creature-hitarea:focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: -2px;
  }

  .bj-creature-thumb {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 4 / 3;
    background: var(--bj-sunken);
    overflow: hidden;
  }

  .bj-creature-thumb > img {
    width: 100%;
    height: 100%;
    display: block;
    border: 0;
    object-fit: cover;
    object-position: center 22%;
  }

  .bj-creature-thumb.is-silhouette > img {
    object-fit: contain;
    object-position: center;
    padding: 14px;
    filter: brightness(0) invert(1) opacity(0.32);
  }

  :global([data-theme="parchment"]) .bj-creature-thumb.is-silhouette > img,
  :global(.theme-light) .bj-creature-thumb.is-silhouette > img {
    filter: brightness(0) opacity(0.38);
  }

  .bj-thumb-fallback {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    color: var(--bj-muted);
    font-size: 1.5rem;
    opacity: 0.45;
  }

  .bj-cr-pill {
    position: absolute;
    left: 8px;
    bottom: 8px;
    padding: 3px 7px;
    border-radius: 6px;
    border: 1px solid rgb(242 236 224 / 16%);
    background: rgb(11 13 18 / 82%);
    backdrop-filter: blur(6px);
    color: #f0ede6;
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.65rem;
    font-weight: 600;
    line-height: 1;
  }

  .bj-creature-body {
    display: grid;
    gap: 4px;
    padding: 12px 13px 13px;
    min-width: 0;
  }

  .bj-creature-name {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    color: var(--bj-text);
    font-size: 0.88rem;
    font-weight: 600;
    line-height: 1.25;
  }

  .bj-creature-type {
    color: var(--bj-muted);
    font-size: 0.74rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-creature-tier {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 2px;
    color: var(--bj-muted);
    font-size: 0.72rem;
    font-weight: 500;
  }

  .bj-tier-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex: 0 0 auto;
  }

  .bj-creature-actions {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 3;
    display: flex;
    gap: 4px;
  }

  .bj-card-mini-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    margin: 0;
    padding: 0;
    border: 1px solid rgb(242 236 224 / 16%);
    border-radius: 7px;
    background: rgb(11 13 18 / 76%);
    backdrop-filter: blur(6px);
    color: rgb(240 237 230 / 78%);
    font-size: 0.7rem;
    cursor: pointer;
    opacity: 0;
    transition:
      opacity 120ms ease,
      color 120ms ease,
      background-color 120ms ease;
  }

  .bj-creature-card:hover .bj-card-mini-btn,
  .bj-card-mini-btn.is-favorite,
  .bj-card-mini-btn:focus-visible {
    opacity: 1;
  }

  .bj-card-mini-btn.is-favorite {
    color: #e4b65d;
  }

  .bj-card-mini-btn:hover {
    color: #ffffff;
    background: rgb(18 22 32 / 90%);
  }

  /* ── Empty State ── */

  .bj-home-empty {
    display: grid;
    justify-items: center;
    gap: 12px;
    padding: 58px 24px;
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
    max-width: 44ch;
    color: var(--bj-muted);
    font-size: 0.78rem;
    line-height: 1.45;
    text-wrap: balance;
  }

  .bj-empty-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    margin-top: 4px;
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
    .bj-collection-scroll {
      padding: 18px 18px 28px;
    }

    .bj-col-controls {
      width: 100%;
    }

    .bj-search-box {
      flex: 1 1 160px;
      width: auto;
    }
  }
</style>
