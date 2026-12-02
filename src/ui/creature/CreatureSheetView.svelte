<script>
  import { onMount, untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import gsap from "gsap";
  import { splitDisplayName } from "../../../scripts/core/display-names.js";
  import { localize } from "../../../scripts/foundry/foundry-runtime.js";
  import { MOTION_SPEC, resolveMotionLevel } from "../../motion/motion-language.js";
  import {
    DEFAULT_GLOW_DARK,
    DEFAULT_GLOW_LIGHT,
    loadCoverGlowColor,
  } from "../home/ambient-color.js";
  import SortSelect from "../shared/SortSelect.svelte";
  import CreatureRailPanel from "./CreatureRailPanel.svelte";

  let { context = {}, app = null } = $props();

  let rootEl = $state(null);
  let ambientEl = $state(null);
  let lightboxEl = $state(null);

  let activeTab = $state("statblock");
  let lightboxOpen = $state(false);
  let failedArtSrc = $state(null);
  let lastExternalRail = null;

  const artFailed = $derived(Boolean(context.image?.src && failedArtSrc === context.image.src));

  const expandedSections = new SvelteSet();
  const expandedItems = new SvelteSet();

  const glowState = { ...DEFAULT_GLOW_DARK };

  const previewOptions = $derived(
    (context.previewOptions ?? []).map((opt) => ({ value: opt.id, label: opt.name })),
  );

  const selectedPreviewId = $derived(
    context.previewOptions?.find((opt) => opt.selected)?.id ?? "",
  );

  const hasArt = $derived(
    Boolean(context.image?.src && !artFailed),
  );

  const canZoom = $derived(
    hasArt && !context.image?.isSilhouette && !context.error,
  );

  const hasTraitsLedger = $derived(
    Boolean(
      context.showBlock?.skills ||
        context.showBlock?.senses ||
        context.showBlock?.languages ||
        context.showDefenses,
    ),
  );

  function isLightTheme() {
    return Boolean(rootEl?.closest?.('[data-theme="parchment"], .theme-light'));
  }

  function defaultGlow() {
    return isLightTheme() ? DEFAULT_GLOW_LIGHT : DEFAULT_GLOW_DARK;
  }

  function applyGlowVars() {
    if (!ambientEl) return;
    ambientEl.style.setProperty("--glow-r", String(Math.round(glowState.r)));
    ambientEl.style.setProperty("--glow-g", String(Math.round(glowState.g)));
    ambientEl.style.setProperty("--glow-b", String(Math.round(glowState.b)));
    ambientEl.style.setProperty("--glow-a", glowState.a.toFixed(3));
  }

  function tweenAmbientGlow(target) {
    if (!ambientEl) return;
    if (resolveMotionLevel(rootEl) === "off") {
      Object.assign(glowState, target);
      applyGlowVars();
      return;
    }
    gsap.to(glowState, {
      r: target.r,
      g: target.g,
      b: target.b,
      a: target.a,
      duration: 0.55,
      ease: "power2.out",
      overwrite: "auto",
      onUpdate: applyGlowVars,
    });
  }

  function toggleSection(sectionKey) {
    const next = !expandedSections.has(sectionKey);
    if (next) expandedSections.add(sectionKey);
    else expandedSections.delete(sectionKey);
    app?.setSectionExpanded?.(sectionKey, next);
  }

  function toggleItem(itemKey) {
    const next = !expandedItems.has(itemKey);
    if (next) expandedItems.add(itemKey);
    else expandedItems.delete(itemKey);
    app?.setItemExpanded?.(itemKey, next);
  }

  function itemTierValue(choices) {
    return String(choices?.find((choice) => choice.selected)?.value ?? choices?.[0]?.value ?? "");
  }

  function openLightbox() {
    if (!canZoom) return;
    lightboxOpen = true;
  }

  function handleWindowKeydown(event) {
    if (event.key === "Escape" && lightboxOpen) {
      event.preventDefault();
      event.stopPropagation();
      lightboxOpen = false;
    }
  }

  $effect(() => {
    const rail = context.rail;
    if (rail && lastExternalRail !== null && rail !== lastExternalRail) {
      activeTab = rail;
    }
    lastExternalRail = rail ?? null;
  });

  $effect(() => {
    const sections = context.contentSections ?? [];
    untrack(() => {
      for (const section of sections) {
        if (section.expanded) expandedSections.add(section.key);
        for (const item of section.items ?? []) {
          if (item.expanded) expandedItems.add(item.itemKey);
        }
      }
    });
  });

  $effect(() => {
    const src = context.image?.src;
    const isSil = Boolean(context.image?.isSilhouette);
    if (!src || isSil || context.error) {
      untrack(() => tweenAmbientGlow(defaultGlow()));
      return;
    }
    loadCoverGlowColor(src).then((color) => {
      if (!color) {
        tweenAmbientGlow(defaultGlow());
      } else {
        tweenAmbientGlow({ ...color, a: isLightTheme() ? 0.28 : 0.44 });
      }
    });
  });

  $effect(() => {
    if (!lightboxOpen || !lightboxEl) return;
    const level = resolveMotionLevel(rootEl);
    if (level === "off") return;
    gsap.fromTo(
      lightboxEl,
      { autoAlpha: 0, scale: 0.98 },
      {
        autoAlpha: 1,
        scale: 1,
        duration: 0.2,
        ease: MOTION_SPEC.easeOut,
        clearProps: "transform,opacity,visibility",
      },
    );
  });

  onMount(() => {
    Object.assign(glowState, defaultGlow());
    applyGlowVars();
    return () => {
      gsap.killTweensOf(glowState);
    };
  });
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<div bind:this={rootEl} class="bj-creature-shell">
  <div bind:this={ambientEl} class="bj-ambient-glow" aria-hidden="true"></div>

  {#if context.error}
    <div class="bj-error-stage">
      <div class="bj-error-card">
        <i
          class={context.unavailable ? "fa-solid fa-eye-slash" : "fa-solid fa-triangle-exclamation"}
          aria-hidden="true"
        ></i>
        <h2>
          {localize(context.unavailable ? "BESTIARY.CreatureUnavailable" : "BESTIARY.CreatureLoadError")}
        </h2>
      </div>
    </div>
  {:else}
    <div class="bj-sheet-layout">
      <!-- Left Column: Focal Creature Artwork Stage -->
      <aside class="bj-art-column" aria-label={context.creature?.displayName}>
        <div
          class={[
            "bj-art-frame",
            {
              "is-silhouette": context.image?.isSilhouette,
              "is-zoomable": canZoom,
            },
          ]}
        >
          {#if canZoom}
            <button
              type="button"
              class="bj-art-trigger"
              data-tooltip={localize("BESTIARY.Home.ZoomArt")}
              aria-label={localize("BESTIARY.Home.ZoomArt")}
              onclick={openLightbox}
            >
              <img
                src={context.image.src}
                alt={context.creature?.displayName ?? ""}
                style:object-fit={context.image.fit === "contain" ? "contain" : "cover"}
                style:object-position={context.image.position || "center"}
                onerror={() => (failedArtSrc = context.image.src)}
              />
              <span class="bj-zoom-pill" aria-hidden="true">
                <i class="fa-solid fa-expand"></i>
              </span>
            </button>
          {:else if hasArt}
            <img
              class="bj-art-static"
              src={context.image.src}
              alt={context.creature?.displayName ?? ""}
              style:object-fit={context.image.fit === "contain" ? "contain" : "cover"}
              style:object-position={context.image.position || "center"}
              onerror={() => (failedArtSrc = context.image.src)}
            />
          {:else}
            <div class="bj-art-fallback" aria-hidden="true">
              <i class="fa-solid fa-dragon"></i>
            </div>
          {/if}

          <div class="bj-art-scrim" aria-hidden="true"></div>

          <div class="bj-art-top-overlay">
            <div class="bj-art-quick-actions">
              <button
                type="button"
                class={["bj-art-icon-btn", { "is-favorite": context.isFavorite }]}
                data-action="toggleFavorite"
                aria-pressed={context.isFavorite ? "true" : "false"}
                data-tooltip={localize("BESTIARY.ToggleFavorite")}
                aria-label={localize("BESTIARY.ToggleFavorite")}
              >
                <i class={context.isFavorite ? "fa-solid fa-star" : "fa-regular fa-star"} aria-hidden="true"></i>
              </button>

              <button
                type="button"
                class="bj-art-icon-btn"
                data-action="sendToChat"
                data-tooltip={localize("BESTIARY.SendToChatParty")}
                aria-label={localize("BESTIARY.SendToChat")}
              >
                <i class="fa-regular fa-message" aria-hidden="true"></i>
              </button>

              {#if context.isGM}
                <button
                  type="button"
                  class="bj-art-icon-btn"
                  data-action="openSheet"
                  data-tooltip={localize("BESTIARY.OpenSheet")}
                  aria-label={localize("BESTIARY.OpenSheet")}
                >
                  <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
                </button>
                {#if context.hasEntry}
                  <button
                    type="button"
                    class={["bj-art-icon-btn", { "is-active": context.entryLocked }]}
                    data-action="toggleLock"
                    disabled={context.lockDisabled}
                    data-tooltip={context.lockLabel}
                    aria-label={context.lockLabel}
                  >
                    <i class={context.entryLocked ? "fa-solid fa-lock" : "fa-solid fa-lock-open"} aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    class="bj-art-icon-btn"
                    data-action="openEntryEditor"
                    data-tooltip={localize("BESTIARY.Entry.Title")}
                    aria-label={localize("BESTIARY.Entry.Title")}
                  >
                    <i class="fa-solid fa-sliders" aria-hidden="true"></i>
                  </button>
                {/if}
              {/if}
            </div>
          </div>

          <div class="bj-art-bottom-overlay">
            <div class="bj-art-badges">
              <span class="bj-tier-pill">
                <i
                  class={`fa-solid ${context.tierBadge?.icon ?? "fa-circle-question"}`}
                  style:color={context.tierBadge?.color || ""}
                  aria-hidden="true"
                ></i>
                <span>{context.tierBadge?.label ?? ""}</span>
              </span>

              {#if !context.isGM && context.locked}
                <span
                  class="bj-art-lock"
                  data-tooltip={localize("BESTIARY.Lock.Locked")}
                >
                  <i class="fa-solid fa-lock" aria-hidden="true"></i>
                </span>
              {/if}
            </div>

            <h1 class={["bj-creature-heading", { "is-unknown": !context.creature?.knowsName }]}>
              {#each splitDisplayName(context.creature?.displayName ?? "") as part, idx (idx)}{part}{#if idx < splitDisplayName(context.creature?.displayName ?? "").length - 1}<wbr />{/if}{/each}
            </h1>

            <p class="bj-creature-subline">
              {`${context.creature?.typeLabel ?? ""}${context.creature?.showAlignment ? ` · ${context.creature.alignment}` : ""}`}
            </p>
          </div>
        </div>
      </aside>

      <!-- Right Column: Dossier & Navigation Tabs -->
      <section class="bj-dossier-column" aria-label={localize("BESTIARY.Creature")}>
        <header class="bj-dossier-header">
          <div class="bj-segmented" role="tablist" aria-label={localize("BESTIARY.Creature")}>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "statblock" ? "true" : "false"}
              class={["bj-segmented-btn", { "is-active": activeTab === "statblock" }]}
              onclick={() => (activeTab = "statblock")}
            >
              <i class="fa-solid fa-scroll" aria-hidden="true"></i>
              <span>{localize("BESTIARY.Home.StatsTab")}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "knowledge" ? "true" : "false"}
              class={["bj-segmented-btn", { "is-active": activeTab === "knowledge" }]}
              onclick={() => (activeTab = "knowledge")}
            >
              <i class="fa-solid fa-brain" aria-hidden="true"></i>
              <span>{localize("BESTIARY.Knowledge.Tab")}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "comments" ? "true" : "false"}
              class={["bj-segmented-btn", { "is-active": activeTab === "comments" }]}
              onclick={() => (activeTab = "comments")}
            >
              <i class="fa-regular fa-comments" aria-hidden="true"></i>
              <span>{localize("BESTIARY.Comments.Tab")}</span>
              {#if context.comments?.total}
                <span class="bj-tab-count">{context.comments.total}</span>
              {/if}
            </button>

            {#if context.isGM && context.hasEntry}
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "config" ? "true" : "false"}
                class={["bj-segmented-btn", { "is-active": activeTab === "config" }]}
                onclick={() => (activeTab = "config")}
              >
                <i class="fa-solid fa-layer-group" aria-hidden="true"></i>
                <span>{localize("BESTIARY.Tier.Tab")}</span>
              </button>
            {/if}
          </div>

          {#if context.isGM && previewOptions.length}
            <div class="bj-dossier-tools">
              <div class="bj-preview-picker" data-tooltip={localize("BESTIARY.Preview.Tooltip")}>
                <i class="fa-solid fa-user-secret" aria-hidden="true"></i>
                <SortSelect
                  value={selectedPreviewId}
                  options={previewOptions}
                  ariaLabel={localize("BESTIARY.Preview.Banner")}
                  onChange={(nextUserId) => app?.setPreviewUser?.(nextUserId)}
                />
              </div>
            </div>
          {/if}
        </header>

        {#if context.isPreviewing}
          <div class="bj-preview-banner">
            <i class="fa-solid fa-eye" aria-hidden="true"></i>
            <span>{localize("BESTIARY.Preview.Banner")} <strong>{context.previewUserName}</strong></span>
            <button type="button" class="bj-preview-exit" data-action="clearPreview">
              {localize("BESTIARY.Preview.Exit")}
            </button>
          </div>
        {/if}

        <div class="bj-dossier-scroll bestiary-scrollable">
          {#if activeTab === "statblock"}
            {#if context.isBlank}
              <div class="bj-empty-box">
                <i class="fa-solid fa-circle-question" aria-hidden="true"></i>
                <h2>{localize("BESTIARY.Tier.NothingKnown")}</h2>
                <p>{localize("BESTIARY.Tier.NothingKnownHint")}</p>
                <button
                  type="button"
                  class="bj-pill-btn is-active"
                  onclick={() => (activeTab = "knowledge")}
                >
                  <i class="fa-solid fa-brain" aria-hidden="true"></i>
                  <span>{localize("BESTIARY.Knowledge.Tab")}</span>
                </button>
              </div>
            {:else}
              <div class="bj-statblock-stack">
                {#if context.showVitals}
                  <dl class="bj-vitals-grid">
                    {#if context.showBlock?.ac}
                      <div class="bj-vital-cell">
                        <dt>{localize("BESTIARY.ACShort")}</dt>
                        <dd><strong>{context.creature.ac?.value}</strong></dd>
                      </div>
                    {/if}
                    {#if context.showBlock?.hp}
                      <div class={["bj-vital-cell", { "is-danger": context.creature?.lowHp }]}>
                        <dt>{localize("BESTIARY.HP")}</dt>
                        <dd>
                          <strong>{context.creature.hp?.max}</strong>
                          {#if context.creature.hp?.formula}
                            <small>{context.creature.hp.formula}</small>
                          {/if}
                        </dd>
                      </div>
                    {/if}
                    {#if context.showBlock?.cr}
                      <div class="bj-vital-cell">
                        <dt>{localize("BESTIARY.CRShort")}</dt>
                        <dd><strong>{context.creature.crFormatted}</strong></dd>
                      </div>
                    {/if}
                    {#if context.showBlock?.xp}
                      <div class="bj-vital-cell">
                        <dt>{localize("BESTIARY.XP")}</dt>
                        <dd><strong>{context.creature.xp}</strong></dd>
                      </div>
                    {/if}
                  </dl>
                {/if}

                {#if context.showAbilities}
                  <section class="bj-sheet-card" aria-label={localize("BESTIARY.Abilities")}>
                    <h2 class="bj-card-kicker">{localize("BESTIARY.Abilities")}</h2>
                    <div class="bj-abilities-grid">
                      {#each context.abilityEntries ?? [] as ability (ability.key)}
                        <div class="bj-ability-box" data-tooltip={ability.fullLabel}>
                          <span class="bj-ab-label">{ability.label}</span>
                          <strong class="bj-ab-mod">{ability.mod}</strong>
                          <small class="bj-ab-meta">
                            {ability.value} · {localize("BESTIARY.SaveShort")} {ability.save}
                          </small>
                        </div>
                      {/each}
                    </div>
                  </section>
                {/if}

                {#if context.showBlock?.speed || hasTraitsLedger}
                  <section class="bj-sheet-card">
                    <dl class="bj-traits-list">
                      {#if context.showBlock?.speed}
                        <div class="bj-trait-row">
                          <dt>{localize("BESTIARY.Speed")}</dt>
                          <dd class="bj-inline-values">
                            {#each context.speedEntries ?? [] as spd (spd.label)}
                              <span>{spd.label} <strong>{spd.value}</strong></span>
                            {/each}
                            {#each context.creature?.movementTraits ?? [] as tr (tr)}
                              <em>{tr}</em>
                            {/each}
                          </dd>
                        </div>
                      {/if}
                      {#if context.showBlock?.skills}
                        <div class="bj-trait-row">
                          <dt>{localize("BESTIARY.Skills")}</dt>
                          <dd class="bj-inline-values">
                            {#each context.skillEntries ?? [] as sk (sk.label)}
                              <span>{sk.label} <strong>{sk.total}</strong></span>
                            {/each}
                          </dd>
                        </div>
                      {/if}
                      {#if context.showBlock?.senses}
                        <div class="bj-trait-row">
                          <dt>{localize("BESTIARY.Senses")}</dt>
                          <dd class="bj-inline-values">
                            {#each context.senseEntries ?? [] as sense (sense.label)}
                              <span>{sense.label} <strong>{sense.value}</strong></span>
                            {/each}
                          </dd>
                        </div>
                      {/if}
                      {#if context.showBlock?.languages}
                        <div class="bj-trait-row">
                          <dt>{localize("BESTIARY.Languages")}</dt>
                          <dd class="bj-inline-values">
                            {#each context.creature?.languages ?? [] as lang (lang)}
                              <span>{lang}</span>
                            {/each}
                          </dd>
                        </div>
                      {/if}
                      {#if context.showDefenses}
                        <div class="bj-trait-row">
                          <dt>{localize("BESTIARY.Defenses")}</dt>
                          <dd class="bj-defenses-col">
                            {#if (context.damageDefenses ?? []).length}
                              <div class="bj-chip-list">
                                {#each context.damageDefenses as def (`${def.title}:${def.label}`)}
                                  <span class={["bj-def-chip", `is-${def.kind}`]} data-tooltip={def.title}>
                                    <i class={`fa-solid ${def.icon}`} aria-hidden="true"></i>
                                    <span>{def.label}</span>
                                  </span>
                                {/each}
                              </div>
                            {/if}
                            {#if context.showBlock?.conditionImmunities}
                              <div class="bj-inline-values">
                                {#each context.creature?.conditionImmunities ?? [] as cond (cond)}
                                  <span>{cond}</span>
                                {/each}
                              </div>
                            {/if}
                          </dd>
                        </div>
                      {/if}
                    </dl>
                  </section>
                {/if}

                {#each context.contentSections ?? [] as section (section.key)}
                  {@const isSecOpen = expandedSections.has(section.key)}
                  <section class={["bj-accordion", { "is-gm-only": section.blockHiddenForPlayers }]}>
                    <button
                      type="button"
                      class="bj-accordion-toggle"
                      aria-expanded={isSecOpen ? "true" : "false"}
                      onclick={() => toggleSection(section.key)}
                    >
                      <span class="bj-acc-title">
                        <i class={`fa-solid ${section.icon}`} aria-hidden="true"></i>
                        <strong>{section.label}</strong>
                      </span>

                      {#if section.blockHiddenForPlayers}
                        <span class="bj-gm-only-pill">
                          <i class="fa-solid fa-eye-slash" aria-hidden="true"></i>
                          <span>{localize("BESTIARY.Tier.GmOnly")}</span>
                        </span>
                      {/if}

                      {#if section.count}
                        <span class="bj-acc-count">{section.count}</span>
                      {/if}

                      <i
                        class={["fa-solid bj-acc-chevron", isSecOpen ? "fa-chevron-up" : "fa-chevron-down"]}
                        aria-hidden="true"
                      ></i>
                    </button>

                    {#if isSecOpen}
                      <div class="bj-accordion-body">
                        {#if section.isBiography}
                          <div class="bj-rich-text">{@html section.biography}</div>
                        {:else}
                          <div class="bj-items-list">
                            {#each section.items ?? [] as item (item.itemKey)}
                              {@const isItemOpen = expandedItems.has(item.itemKey)}
                              <article class={["bj-item-row", { "is-hidden-item": item.hiddenForPlayers }]}>
                                <div class="bj-item-head">
                                  <button
                                    type="button"
                                    class="bj-item-toggle"
                                    aria-expanded={isItemOpen ? "true" : "false"}
                                    onclick={() => toggleItem(item.itemKey)}
                                  >
                                    {#if item.img}
                                      <img class="bj-item-icon" src={item.img} alt="" />
                                    {/if}
                                    <span class="bj-item-title-block">
                                      <strong>{item.name}</strong>
                                      {#if item.primaryActivity?.typeLabel || item.primaryActivity?.attack || item.primaryActivity?.range}
                                        <small>
                                          {[item.primaryActivity?.typeLabel, item.primaryActivity?.attack, item.primaryActivity?.range]
                                            .filter(Boolean)
                                            .join(" · ")}
                                        </small>
                                      {/if}
                                    </span>
                                    {#if item.primaryActivity?.damage}
                                      <span class="bj-dmg-chip">{item.primaryActivity.damage}</span>
                                    {/if}
                                    <i
                                      class={["fa-solid bj-item-chev", isItemOpen ? "fa-chevron-up" : "fa-chevron-down"]}
                                      aria-hidden="true"
                                    ></i>
                                  </button>

                                  {#if context.isGM}
                                    <div class="bj-item-tier" data-tooltip={localize("BESTIARY.Tier.ItemHint")}>
                                      <SortSelect
                                        value={itemTierValue(item.tierChoices)}
                                        options={item.tierChoices ?? []}
                                        disabled={context.locked}
                                        ariaLabel={localize("BESTIARY.Tier.ItemHint")}
                                        onChange={(nextVal) => app?.setItemTier?.(item.blockKey, item.itemId, nextVal)}
                                      />
                                    </div>
                                  {/if}
                                </div>

                                {#if isItemOpen}
                                  <div class="bj-item-body">
                                    {#if (item.tags ?? []).length}
                                      <div class="bj-item-tags">
                                        {#each item.tags as tag (`${tag.label}:${tag.value}`)}
                                          <span class="bj-item-tag">
                                            <em>{localize(tag.label)}</em>
                                            <strong>{tag.value}</strong>
                                          </span>
                                        {/each}
                                      </div>
                                    {/if}
                                    {#if item.description}
                                      <div class="bj-rich-text">{@html item.description}</div>
                                    {/if}
                                  </div>
                                {/if}
                              </article>
                            {/each}
                          </div>
                        {/if}
                      </div>
                    {/if}
                  </section>
                {/each}
              </div>
            {/if}
          {:else}
            <CreatureRailPanel {context} {app} activeTab={activeTab} />
          {/if}
        </div>
      </section>
    </div>
  {/if}

  {#if lightboxOpen && canZoom}
    <div bind:this={lightboxEl} class="bj-lightbox" role="dialog" aria-modal="true" aria-label={context.creature?.displayName}>
      <button
        type="button"
        class="bj-lightbox-backdrop"
        aria-label={localize("BESTIARY.Home.CloseLightbox")}
        onclick={() => (lightboxOpen = false)}
      ></button>

      <div class="bj-lightbox-inner">
        <img src={context.image.src} alt={context.creature?.displayName ?? ""} />
        <div class="bj-lightbox-bar">
          <span>{context.creature?.displayName ?? ""}</span>
          <button
            type="button"
            class="bj-lightbox-close"
            aria-label={localize("BESTIARY.Home.CloseLightbox")}
            onclick={() => (lightboxOpen = false)}
          >
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .bj-creature-shell {
    --bj-canvas-bg: #0b0d12;
    --bj-surface: #12151d;
    --bj-sunken: #090b10;
    --bj-elevated: #222633;
    --bj-text: #f0ede6;
    --bj-muted: #8e8c87;
    --bj-hairline: rgb(242 236 224 / 8%);
    --bj-hairline-strong: rgb(242 236 224 / 15%);
    --bj-focus-border: rgb(242 236 224 / 36%);
    --bj-inner-frame: rgb(242 236 224 / 10%);
    --bj-control-bg: rgb(255 255 255 / 4%);
    --bj-control-hover: rgb(255 255 255 / 8%);
    --bj-primary-bg: #e6e2d8;
    --bj-primary-text: #12151d;
    --bj-bar-complete: #63c393;

    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    color: var(--bj-text);
    background: var(--bj-canvas-bg);
    font-family: var(--suite-font-body, "Bestiary Onest", system-ui, sans-serif);
    overflow: hidden;
  }

  :global([data-theme="parchment"]) .bj-creature-shell,
  :global(.theme-light) .bj-creature-shell {
    --bj-canvas-bg: #f4efe6;
    --bj-surface: #ece6da;
    --bj-sunken: #e4ddd0;
    --bj-elevated: #faf7f1;
    --bj-text: #1c1915;
    --bj-muted: #5b544b;
    --bj-hairline: rgb(28 25 21 / 10%);
    --bj-hairline-strong: rgb(28 25 21 / 18%);
    --bj-focus-border: rgb(28 25 21 / 38%);
    --bj-inner-frame: rgb(255 250 242 / 24%);
    --bj-control-bg: rgb(28 25 21 / 4%);
    --bj-control-hover: rgb(28 25 21 / 8%);
    --bj-primary-bg: #1c1915;
    --bj-primary-text: #f4efe6;
  }

  .bj-ambient-glow {
    position: absolute;
    inset: 0 0 auto 0;
    height: 360px;
    z-index: 0;
    pointer-events: none;
    background: radial-gradient(
      68% 100% at 24% 0%,
      rgb(var(--glow-r, 168) var(--glow-g, 174) var(--glow-b, 190) / var(--glow-a, 0.11)),
      transparent 76%
    );
  }

  .bj-error-stage {
    position: relative;
    z-index: 1;
    display: grid;
    place-items: center;
    height: 100%;
    padding: 32px;
  }

  .bj-error-card {
    display: grid;
    justify-items: center;
    gap: 12px;
    padding: 32px 40px;
    border: 1px dashed var(--bj-hairline-strong);
    border-radius: 14px;
    color: var(--bj-muted);
    text-align: center;
  }

  .bj-error-card i {
    font-size: 1.6rem;
    opacity: 0.7;
  }

  .bj-error-card h2 {
    margin: 0;
    font-size: 0.96rem;
    color: var(--bj-text);
  }

  /* ── 2-Column Artbook Split ── */

  .bj-sheet-layout {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: minmax(300px, 38%) minmax(0, 1fr);
    gap: 20px;
    height: 100%;
    min-height: 0;
    padding: 18px 22px 20px;
  }

  /* ── Left Focal Artwork Column ── */

  .bj-art-column {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .bj-art-frame {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    border-radius: 16px;
    border: 1px solid var(--bj-hairline-strong);
    background: #10131b;
    box-shadow: 0 22px 44px rgb(0 0 0 / 48%);
    overflow: hidden;
  }

  :global([data-theme="parchment"]) .bj-art-frame,
  :global(.theme-light) .bj-art-frame {
    box-shadow: 0 18px 34px rgb(28 25 21 / 18%);
  }

  .bj-art-frame::after {
    content: "";
    position: absolute;
    inset: 10px;
    border-radius: 10px;
    border: 1px solid var(--bj-inner-frame);
    pointer-events: none;
    z-index: 2;
  }

  .bj-art-trigger {
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: zoom-in;
  }

  .bj-art-trigger > img,
  .bj-art-static {
    width: 100%;
    height: 100%;
    display: block;
    border: 0;
    transition: transform 320ms cubic-bezier(0.16, 1, 0.3, 1);
  }

  .bj-art-frame.is-zoomable:hover .bj-art-trigger > img {
    transform: scale(1.025);
  }

  .bj-art-frame.is-silhouette .bj-art-static {
    filter: brightness(0) invert(1) opacity(0.28);
  }

  :global([data-theme="parchment"]) .bj-art-frame.is-silhouette .bj-art-static,
  :global(.theme-light) .bj-art-frame.is-silhouette .bj-art-static {
    filter: brightness(0) opacity(0.35);
  }

  .bj-art-fallback {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    color: var(--bj-muted);
    font-size: 3rem;
    opacity: 0.35;
  }

  .bj-zoom-pill {
    position: absolute;
    right: 16px;
    bottom: 16px;
    z-index: 4;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: 8px;
    border: 1px solid rgb(242 236 224 / 22%);
    background: rgb(11 13 18 / 76%);
    backdrop-filter: blur(8px);
    color: #f0ede6;
    font-size: 0.74rem;
    opacity: 0;
    transition: opacity 150ms ease;
  }

  .bj-art-frame:hover .bj-zoom-pill,
  .bj-art-trigger:focus-visible .bj-zoom-pill {
    opacity: 1;
  }

  .bj-art-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to top,
      rgb(8 10 15 / 96%) 0%,
      rgb(8 10 15 / 72%) 28%,
      rgb(8 10 15 / 12%) 56%,
      rgb(8 10 15 / 42%) 100%
    );
    pointer-events: none;
    z-index: 1;
  }

  .bj-art-top-overlay {
    position: absolute;
    top: 16px;
    left: 16px;
    right: 16px;
    z-index: 4;
    display: flex;
    align-items: flex-start;
    justify-content: flex-end;
    gap: 10px;
    pointer-events: none;
  }

  .bj-art-quick-actions {
    display: flex;
    align-items: center;
    gap: 5px;
    pointer-events: auto;
  }

  .bj-art-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    margin: 0;
    padding: 0;
    border: 1px solid rgb(242 236 224 / 20%);
    border-radius: 8px;
    background: rgb(11 13 18 / 78%);
    backdrop-filter: blur(8px);
    color: #e6e2d8;
    font-size: 0.74rem;
    cursor: pointer;
    transition:
      background-color 120ms ease,
      border-color 120ms ease,
      transform 80ms ease;
  }

  .bj-art-icon-btn:hover:not(:disabled) {
    background: rgb(22 26 36 / 92%);
    border-color: rgb(242 236 224 / 36%);
  }

  .bj-art-icon-btn:active:not(:disabled) {
    transform: scale(0.95);
  }

  .bj-art-icon-btn.is-favorite {
    color: #e4b65d;
  }

  .bj-art-icon-btn.is-active {
    background: rgb(230 226 216 / 90%);
    color: #12151d;
  }

  .bj-art-bottom-overlay {
    position: absolute;
    left: 20px;
    right: 54px;
    bottom: 20px;
    z-index: 3;
    display: grid;
    gap: 7px;
    pointer-events: none;
  }

  .bj-art-badges {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .bj-tier-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 24px;
    padding: 0 9px;
    border-radius: 999px;
    border: 1px solid rgb(242 236 224 / 20%);
    background: rgb(11 13 18 / 80%);
    backdrop-filter: blur(8px);
    color: #f0ede6;
    font-size: 0.71rem;
    font-weight: 500;
  }

  .bj-art-lock {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 999px;
    border: 1px solid rgb(242 236 224 / 20%);
    background: rgb(11 13 18 / 80%);
    color: #e6e2d8;
    font-size: 0.66rem;
    pointer-events: auto;
  }

  .bj-creature-heading {
    margin: 0;
    color: #f4f1ea;
    font-family: var(--suite-font-display, "Bestiary Unbounded", sans-serif);
    font-size: 1.42rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.15;
    text-shadow: 0 2px 14px rgb(0 0 0 / 65%);
  }

  .bj-creature-heading.is-unknown {
    opacity: 0.78;
    font-style: italic;
  }

  .bj-creature-subline {
    margin: 0;
    color: rgb(240 237 230 / 78%);
    font-size: 0.78rem;
  }

  /* ── Right Dossier Column ── */

  .bj-dossier-column {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .bj-dossier-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--bj-hairline);
  }

  .bj-segmented {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px;
    padding: 3px;
    border: 1px solid var(--bj-hairline);
    border-radius: 9px;
    background: var(--bj-sunken);
  }

  .bj-segmented-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    margin: 0;
    padding: 0 10px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--bj-muted);
    font-family: inherit;
    font-size: 0.76rem;
    font-weight: 500;
    line-height: 1;
    cursor: pointer;
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }

  .bj-segmented-btn:hover {
    color: var(--bj-text);
  }

  .bj-segmented-btn.is-active {
    background: var(--bj-elevated);
    color: var(--bj-text);
  }

  .bj-tab-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: 999px;
    background: var(--bj-control-hover);
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.65rem;
  }

  .bj-dossier-tools {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .bj-preview-picker {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    color: var(--bj-muted);
    font-size: 0.76rem;
  }

  .bj-pill-btn {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 30px;
    margin: 0;
    padding: 0 11px;
    border: 1px solid var(--bj-hairline-strong);
    border-radius: 8px;
    background: var(--bj-control-bg);
    color: var(--bj-text);
    font-family: inherit;
    font-size: 0.76rem;
    font-weight: 500;
    cursor: pointer;
  }

  .bj-pill-btn:hover {
    background: var(--bj-control-hover);
  }

  .bj-pill-btn.is-active {
    background: var(--bj-elevated);
    border-color: var(--bj-focus-border);
  }

  .bj-preview-banner {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
    padding: 7px 12px;
    border: 1px solid var(--bj-hairline-strong);
    border-radius: 9px;
    background: var(--bj-surface);
    font-size: 0.78rem;
    color: var(--bj-muted);
  }

  .bj-preview-banner strong {
    color: var(--bj-text);
  }

  .bj-preview-exit {
    margin-left: auto;
    height: 24px;
    padding: 0 9px;
    border: 1px solid var(--bj-hairline-strong);
    border-radius: 6px;
    background: var(--bj-control-bg);
    color: var(--bj-text);
    font-family: inherit;
    font-size: 0.72rem;
    cursor: pointer;
  }

  .bj-dossier-scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: 16px 4px 12px 0;
    scrollbar-width: thin;
  }

  /* ── Statblock Dossier ── */

  .bj-empty-box {
    display: grid;
    justify-items: center;
    gap: 10px;
    padding: 52px 24px;
    border: 1px dashed var(--bj-hairline-strong);
    border-radius: 14px;
    color: var(--bj-muted);
    text-align: center;
  }

  .bj-empty-box i {
    font-size: 1.5rem;
    opacity: 0.7;
  }

  .bj-empty-box h2 {
    margin: 0;
    font-size: 0.96rem;
    color: var(--bj-text);
  }

  .bj-empty-box p {
    margin: 0;
    font-size: 0.8rem;
  }

  .bj-statblock-stack {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .bj-vitals-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
    gap: 10px;
    margin: 0;
  }

  .bj-vital-cell {
    display: grid;
    gap: 3px;
    padding: 10px 12px;
    border: 1px solid var(--bj-hairline);
    border-radius: 10px;
    background: var(--bj-surface);
  }

  .bj-vital-cell dt {
    color: var(--bj-muted);
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.64rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .bj-vital-cell dd {
    display: flex;
    align-items: baseline;
    gap: 6px;
    margin: 0;
    color: var(--bj-text);
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 1.08rem;
    font-weight: 700;
  }

  .bj-vital-cell dd small {
    font-size: 0.72rem;
    font-weight: 400;
    color: var(--bj-muted);
  }

  .bj-sheet-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px 16px;
    border: 1px solid var(--bj-hairline);
    border-radius: 12px;
    background: var(--bj-surface);
  }

  .bj-card-kicker {
    margin: 0;
    color: var(--bj-muted);
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.66rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .bj-abilities-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 8px;
  }

  .bj-ability-box {
    display: grid;
    justify-items: center;
    gap: 2px;
    padding: 9px 6px;
    border: 1px solid var(--bj-hairline);
    border-radius: 9px;
    background: var(--bj-control-bg);
    text-align: center;
  }

  .bj-ab-label {
    color: var(--bj-muted);
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.64rem;
    font-weight: 600;
    text-transform: uppercase;
  }

  .bj-ab-mod {
    color: var(--bj-text);
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 1rem;
    font-weight: 700;
  }

  .bj-ab-meta {
    color: var(--bj-muted);
    font-size: 0.68rem;
  }

  .bj-traits-list {
    display: flex;
    flex-direction: column;
    gap: 9px;
    margin: 0;
  }

  .bj-trait-row {
    display: grid;
    grid-template-columns: 118px minmax(0, 1fr);
    gap: 10px;
    align-items: baseline;
  }

  .bj-trait-row dt {
    color: var(--bj-muted);
    font-size: 0.74rem;
    font-weight: 600;
  }

  .bj-trait-row dd {
    margin: 0;
    color: var(--bj-text);
    font-size: 0.8rem;
    line-height: 1.45;
  }

  .bj-inline-values {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
  }

  .bj-defenses-col {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .bj-chip-list {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .bj-def-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 8px;
    border: 1px solid var(--bj-hairline-strong);
    border-radius: 999px;
    background: var(--bj-control-bg);
    font-size: 0.73rem;
  }

  .bj-def-chip.is-positive > i {
    color: #63c393;
  }

  .bj-def-chip.is-danger > i {
    color: #ea7670;
  }

  /* ── Accordions ── */

  .bj-accordion {
    border: 1px solid var(--bj-hairline);
    border-radius: 12px;
    background: var(--bj-surface);
  }

  .bj-accordion-toggle {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    height: 40px;
    margin: 0;
    padding: 0 14px;
    border: 0;
    background: transparent;
    color: var(--bj-text);
    font-family: inherit;
    font-size: 0.84rem;
    text-align: left;
    cursor: pointer;
  }

  .bj-acc-title {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-right: auto;
  }

  .bj-acc-title > i {
    color: var(--bj-muted);
    font-size: 0.78rem;
  }

  .bj-gm-only-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--bj-control-bg);
    color: var(--bj-muted);
    font-size: 0.68rem;
  }

  .bj-acc-count {
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.72rem;
    color: var(--bj-muted);
  }

  .bj-acc-chevron {
    font-size: 0.68rem;
    color: var(--bj-muted);
  }

  .bj-accordion-body {
    padding: 4px 12px 12px;
  }

  .bj-items-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .bj-item-row {
    border: 1px solid var(--bj-hairline);
    border-radius: 9px;
    background: var(--bj-control-bg);
  }

  .bj-item-row.is-hidden-item {
    opacity: 0.76;
  }

  .bj-item-head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-right: 8px;
  }

  .bj-item-toggle {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 9px;
    margin: 0;
    padding: 8px 10px;
    border: 0;
    background: transparent;
    color: inherit;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
  }

  .bj-item-icon {
    width: 24px;
    height: 24px;
    border-radius: 6px;
    object-fit: cover;
    flex: 0 0 auto;
  }

  .bj-item-title-block {
    display: grid;
    min-width: 0;
    margin-right: auto;
    gap: 1px;
  }

  .bj-item-title-block strong {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--bj-text);
  }

  .bj-item-title-block small {
    font-size: 0.72rem;
    color: var(--bj-muted);
  }

  .bj-dmg-chip {
    padding: 2px 7px;
    border-radius: 6px;
    background: var(--bj-surface);
    border: 1px solid var(--bj-hairline-strong);
    font-family: var(--suite-font-mono, "Bestiary JetBrains Mono", monospace);
    font-size: 0.7rem;
    color: var(--bj-text);
  }

  .bj-item-chev {
    font-size: 0.65rem;
    color: var(--bj-muted);
  }

  .bj-item-body {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 12px 10px;
    border-top: 1px solid var(--bj-hairline);
    padding-top: 8px;
  }

  .bj-item-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .bj-item-tag {
    display: inline-flex;
    gap: 5px;
    padding: 2px 7px;
    border-radius: 6px;
    background: var(--bj-surface);
    font-size: 0.71rem;
  }

  .bj-item-tag em {
    font-style: normal;
    color: var(--bj-muted);
  }

  .bj-rich-text {
    font-size: 0.8rem;
    line-height: 1.5;
    color: var(--bj-text);
    overflow-wrap: anywhere;
  }

  .bj-rich-text :global(p) {
    margin: 0 0 6px;
  }

  .bj-rich-text :global(p:last-child) {
    margin-bottom: 0;
  }

  /* ── Fullscreen Artwork Lightbox ── */

  .bj-lightbox {
    position: absolute;
    inset: 0;
    z-index: 60;
    display: grid;
    place-items: center;
    padding: 28px;
  }

  .bj-lightbox-backdrop {
    position: absolute;
    inset: 0;
    margin: 0;
    padding: 0;
    border: 0;
    background: rgb(6 8 12 / 90%);
    backdrop-filter: blur(14px);
    cursor: zoom-out;
  }

  .bj-lightbox-inner {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    max-width: 100%;
    max-height: 100%;
  }

  .bj-lightbox-inner img {
    max-width: min(880px, 88vw);
    max-height: 76dvh;
    object-fit: contain;
    border-radius: 14px;
    border: 1px solid rgb(242 236 224 / 16%);
    box-shadow: 0 28px 64px rgb(0 0 0 / 72%);
  }

  .bj-lightbox-bar {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 6px 8px 6px 14px;
    border: 1px solid rgb(242 236 224 / 16%);
    border-radius: 999px;
    background: rgb(18 21 29 / 88%);
    color: #f0ede6;
    font-size: 0.82rem;
    font-weight: 500;
  }

  .bj-lightbox-close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgb(255 255 255 / 10%);
    color: #f0ede6;
    cursor: pointer;
  }

  .bj-lightbox-close:hover {
    background: rgb(255 255 255 / 20%);
  }

  @container bestiary-window (max-width: 820px) {
    .bj-sheet-layout {
      grid-template-columns: minmax(0, 1fr);
      overflow-y: auto;
    }

    .bj-art-frame {
      min-height: 280px;
      max-height: 360px;
    }

    .bj-abilities-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .bj-trait-row {
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
    }
  }
</style>
