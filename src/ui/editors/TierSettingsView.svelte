<script>
  let { context, app } = $props();

  function t(key) {
    return globalThis.game?.i18n?.localize?.(key) ?? key;
  }

  const TIER_SWATCHES = {
    unknown: "#8e8c87",
    rumors: "#d48a46",
    studied: "#4ab5a8",
    mastered: "#d4a259",
    embers: "#d96b43",
    arcane: "#9b82e8",
    forest: "#5cb88a",
    frost: "#5ca3d9",
    rose: "#d96894",
    crimson: "#d95959",
  };

  function swatchFor(color) {
    return TIER_SWATCHES[color] ?? TIER_SWATCHES.unknown;
  }

  const isTiersTab = $derived(context?.isTiersTab !== false);
  const isBlocksTab = $derived(Boolean(context?.isBlocksTab));
  const tierRows = $derived(context?.tierRows ?? []);
  const groups = $derived(context?.groups ?? []);
  const encounterOptions = $derived(context?.encounterOptions ?? []);
  const saving = $derived(Boolean(context?.saving));

  function handleTabKeydown(event, tab) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextTab = tab === "tiers" ? "blocks" : "tiers";
    app?.setTab?.(nextTab);
  }
</script>

<div class="bj-tiers-shell">
  <div class="bj-tiers-glow" aria-hidden="true"></div>

  <header class="bj-tiers-header">
    <div class="bj-tiers-heading">
      <h1 class="bj-tiers-title">{t("BESTIARY.Tier.WorldTitle")}</h1>
      <p class="bj-tiers-lead">{isTiersTab ? context?.levelsHint : context?.hint}</p>
    </div>

    <button
      type="button"
      class="bj-tiers-secondary-btn"
      disabled={saving}
      onclick={() => app?.restoreDefaults?.()}
    >
      <i class="fa-solid fa-rotate-left" aria-hidden="true"></i>
      <span>{t("BESTIARY.Restore")}</span>
    </button>
  </header>

  <div class="bj-tiers-tabs" role="tablist" aria-label={t("BESTIARY.Tier.WorldTitle")}>
    <button
      type="button"
      role="tab"
      aria-selected={isTiersTab ? "true" : "false"}
      tabindex={isTiersTab ? 0 : -1}
      class={["bj-tiers-tab", { "is-active": isTiersTab }]}
      onclick={() => app?.setTab?.("tiers")}
      onkeydown={(e) => handleTabKeydown(e, "tiers")}
    >
      <i class="fa-solid fa-stairs" aria-hidden="true"></i>
      <span>{t("BESTIARY.Tier.LevelsTab")}</span>
      <span class="bj-tiers-tab-badge">{context?.tierCount ?? tierRows.length}</span>
    </button>

    <button
      type="button"
      role="tab"
      aria-selected={isBlocksTab ? "true" : "false"}
      tabindex={isBlocksTab ? 0 : -1}
      class={["bj-tiers-tab", { "is-active": isBlocksTab }]}
      onclick={() => app?.setTab?.("blocks")}
      onkeydown={(e) => handleTabKeydown(e, "blocks")}
    >
      <i class="fa-solid fa-table-list" aria-hidden="true"></i>
      <span>{t("BESTIARY.Tier.BlocksTab")}</span>
    </button>
  </div>

  <div class="bj-tiers-body bestiary-scrollable" role="tabpanel">
    {#if isTiersTab}
      <div class="bj-tier-list">
        {#each tierRows as row (row.id ?? row.index)}
          {@const swatch = swatchFor(row.color)}
          <article
            class={["bj-tier-card", { "is-base": row.isBase }]}
            style={`--tier-swatch: ${swatch};`}
          >
            <div class="bj-tier-badge" aria-hidden="true">
              <i class={`fa-solid ${row.icon}`}></i>
              <span>{row.index}</span>
            </div>

            <div class="bj-tier-fields">
              <div class="bj-tier-row-top">
                <label class="bj-tier-field">
                  <span class="bj-tier-label">{t("BESTIARY.Tier.FieldName")}</span>
                  <input
                    type="text"
                    class="bj-tier-input"
                    value={row.displayLabel}
                    disabled={saving}
                    oninput={(e) => app?.updateTierField?.(row.index, "label", e.currentTarget.value)}
                  />
                </label>

                <label class="bj-tier-field">
                  <span class="bj-tier-label">{t("BESTIARY.Tier.FieldIcon")}</span>
                  <select
                    class="bj-tier-select"
                    value={row.icon}
                    disabled={saving}
                    onchange={(e) => app?.updateTierField?.(row.index, "icon", e.currentTarget.value)}
                  >
                    {#each row.iconOptions as opt (opt.value)}
                      <option value={opt.value}>{opt.label}</option>
                    {/each}
                  </select>
                </label>

                <label class="bj-tier-field">
                  <span class="bj-tier-label">{t("BESTIARY.Tier.FieldColor")}</span>
                  <select
                    class="bj-tier-select"
                    value={row.color}
                    disabled={saving}
                    onchange={(e) => app?.updateTierField?.(row.index, "color", e.currentTarget.value)}
                  >
                    {#each row.colorOptions as opt (opt.value)}
                      <option value={opt.value}>{opt.label}</option>
                    {/each}
                  </select>
                </label>
              </div>

              <label class="bj-tier-field">
                <span class="bj-tier-label">{t("BESTIARY.Tier.FieldHint")}</span>
                <input
                  type="text"
                  class="bj-tier-input"
                  value={row.displayHint}
                  placeholder={t("BESTIARY.Tier.FieldHintPlaceholder")}
                  disabled={saving}
                  oninput={(e) => app?.updateTierField?.(row.index, "hint", e.currentTarget.value)}
                />
              </label>
            </div>

            <div class="bj-tier-actions">
              <button
                type="button"
                class="bj-tier-icon-btn"
                disabled={saving || !row.canInsertBelow}
                data-tooltip={t("BESTIARY.Tier.InsertBelow")}
                aria-label={t("BESTIARY.Tier.InsertBelow")}
                onclick={() => app?.insertTier?.(row.index)}
              >
                <i class="fa-solid fa-plus" aria-hidden="true"></i>
              </button>

              <button
                type="button"
                class="bj-tier-icon-btn"
                disabled={saving || !row.canMoveUp}
                data-tooltip={t("BESTIARY.Tier.MoveUp")}
                aria-label={t("BESTIARY.Tier.MoveUp")}
                onclick={() => app?.moveTier?.(row.index, row.index - 1)}
              >
                <i class="fa-solid fa-arrow-up" aria-hidden="true"></i>
              </button>

              <button
                type="button"
                class="bj-tier-icon-btn"
                disabled={saving || !row.canMoveDown}
                data-tooltip={t("BESTIARY.Tier.MoveDown")}
                aria-label={t("BESTIARY.Tier.MoveDown")}
                onclick={() => app?.moveTier?.(row.index, row.index + 1)}
              >
                <i class="fa-solid fa-arrow-down" aria-hidden="true"></i>
              </button>

              <button
                type="button"
                class="bj-tier-icon-btn is-danger"
                disabled={saving || !row.canRemove}
                data-tooltip={t("BESTIARY.Tier.RemoveLevel")}
                aria-label={t("BESTIARY.Tier.RemoveLevel")}
                onclick={() => app?.removeTier?.(row.index)}
              >
                <i class="fa-solid fa-trash" aria-hidden="true"></i>
              </button>
            </div>
          </article>
        {/each}
      </div>

      <div class="bj-tier-toolbar">
        <div class="bj-tier-toolbar-left">
          <button
            type="button"
            class="bj-tiers-secondary-btn"
            disabled={saving || !context?.canAdd}
            onclick={() => app?.addTier?.()}
          >
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            <span>{t("BESTIARY.Tier.AddLevel")}</span>
          </button>
          {#if context?.maxLevelsNotice}
            <span class="bj-tier-max-notice">{context.maxLevelsNotice}</span>
          {/if}
        </div>

        <label class="bj-tier-encounter-field">
          <span class="bj-tier-label">{t("BESTIARY.Tier.EncounterTarget")}</span>
          <select
            class="bj-tier-select is-encounter"
            value={String(context?.encounterRevealTier ?? 1)}
            disabled={saving}
            onchange={(e) => app?.setEncounterRevealTier?.(Number(e.currentTarget.value))}
          >
            {#each encounterOptions as opt (opt.value)}
              <option value={String(opt.value)}>{opt.label}</option>
            {/each}
          </select>
        </label>
      </div>
    {:else}
      <div class="bj-block-groups">
        {#each groups as group (group.key ?? group.label)}
          <section class="bj-block-group">
            <header class="bj-block-group-head">
              <div class="bj-block-group-title">
                <i class={`fa-solid ${group.icon}`} aria-hidden="true"></i>
                <h3>{group.label}</h3>
                {#if group.overrideCount}
                  <span class="bj-block-override-count">{group.overrideCount}</span>
                {/if}
              </div>
              {#if group.hint}
                <p class="bj-block-group-hint">{group.hint}</p>
              {/if}
            </header>

            <div class="bj-block-rows">
              {#each group.blocks as block (block.key)}
                <label
                  class={[
                    "bj-block-row",
                    {
                      "is-child": block.isChild,
                      "is-overridden": block.isOverridden,
                      "is-never": block.isNever,
                    },
                  ]}
                >
                  <span class="bj-block-row-label">
                    {#if block.isOverridden}
                      <span class="bj-block-dot" aria-hidden="true"></span>
                    {/if}
                    <span>{block.label}</span>
                  </span>

                  <select
                    class="bj-tier-select is-block"
                    value={String(block.choices?.find((c) => c.selected)?.value ?? "")}
                    disabled={saving}
                    onchange={(e) => app?.setBlockTier?.(block.key, Number(e.currentTarget.value))}
                  >
                    {#each block.choices as choice (choice.value)}
                      <option value={String(choice.value)}>{choice.label}</option>
                    {/each}
                  </select>
                </label>
              {/each}
            </div>
          </section>
        {/each}
      </div>
    {/if}
  </div>

  <footer class="bj-tiers-footer">
    <button
      type="button"
      class="bj-tiers-secondary-btn"
      disabled={saving}
      onclick={() => app?.close?.()}
    >
      {t("BESTIARY.Cancel")}
    </button>

    <button
      type="button"
      class="bj-tiers-primary-btn"
      disabled={saving}
      onclick={() => app?.saveConfig?.()}
    >
      {#if saving}
        <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
      {:else}
        <i class="fa-solid fa-check" aria-hidden="true"></i>
      {/if}
      <span>{t("BESTIARY.Save")}</span>
    </button>
  </footer>
</div>

<style>
  .bj-tiers-shell {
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
    --bj-danger: #e26b6b;
    --bj-danger-bg: rgb(226 107 107 / 14%);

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

  :global([data-theme="parchment"]) .bj-tiers-shell,
  :global(.theme-light) .bj-tiers-shell {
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
    --bj-danger: #a1231c;
    --bj-danger-bg: rgb(161 35 28 / 10%);
  }

  .bj-tiers-glow {
    position: absolute;
    inset: 0 0 auto 0;
    height: 200px;
    z-index: 0;
    pointer-events: none;
    background: radial-gradient(
      68% 100% at 50% 0%,
      rgb(168 174 190 / 11%),
      transparent 78%
    );
  }

  .bj-tiers-header,
  .bj-tiers-tabs,
  .bj-tiers-body,
  .bj-tiers-footer {
    position: relative;
  }

  .bj-tiers-header {
    z-index: 2;
    flex: 0 0 auto;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 14px;
  }

  .bj-tiers-heading {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .bj-tiers-title {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 700;
    line-height: 1.15;
    letter-spacing: -0.02em;
    color: var(--bj-text);
  }

  .bj-tiers-lead {
    margin: 2px 0 0;
    font-size: 0.8125rem;
    line-height: 1.45;
    color: var(--bj-muted);
  }

  .bj-tiers-tabs {
    z-index: 2;
    flex: 0 0 auto;
    display: inline-flex;
    align-self: flex-start;
    gap: 4px;
    padding: 4px;
    border-radius: 10px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
  }

  .bj-tiers-tab {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    width: auto;
    height: 32px;
    padding: 0 13px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--bj-muted);
    font-size: 0.8rem;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }

  .bj-tiers-tab:hover {
    color: var(--bj-text);
    background: var(--bj-control-bg);
  }

  .bj-tiers-tab.is-active {
    background: var(--bj-accent);
    color: var(--bj-accent-ink);
  }

  .bj-tiers-tab-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 999px;
    background: rgb(128 128 128 / 22%);
    font-size: 0.6875rem;
    font-weight: 700;
    line-height: 1;
  }

  .bj-tiers-body {
    z-index: 1;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding-right: 4px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .bj-tier-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .bj-tier-card {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) auto;
    align-items: start;
    gap: 12px;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
  }

  .bj-tier-badge {
    width: 44px;
    height: 44px;
    border-radius: 10px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    border: 1px solid color-mix(in srgb, var(--tier-swatch, #8e8c87) 42%, transparent);
    background: color-mix(in srgb, var(--tier-swatch, #8e8c87) 14%, var(--bj-surface-2));
    color: var(--tier-swatch, var(--bj-text));
    font-size: 0.875rem;
    line-height: 1;
  }

  .bj-tier-badge span {
    font-size: 0.65rem;
    font-weight: 700;
    color: var(--bj-text);
    opacity: 0.88;
  }

  .bj-tier-fields {
    display: flex;
    flex-direction: column;
    gap: 9px;
    min-width: 0;
  }

  .bj-tier-row-top {
    display: grid;
    grid-template-columns: minmax(140px, 1.4fr) minmax(120px, 1fr) minmax(120px, 1fr);
    gap: 8px;
  }

  .bj-tier-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .bj-tier-label {
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--bj-muted);
  }

  .bj-tier-input,
  .bj-tier-select {
    width: 100%;
    height: 33px;
    padding: 0 10px;
    border-radius: 7px;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-text);
    font-size: 0.8125rem;
    font-weight: 500;
    outline: none;
    box-shadow: none;
    transition:
      border-color 140ms ease,
      background-color 140ms ease,
      box-shadow 140ms ease;
  }

  .bj-tier-input:focus,
  .bj-tier-input:focus-visible,
  .bj-tier-select:focus,
  .bj-tier-select:focus-visible {
    outline: none;
    border-color: var(--bj-focus-border);
    background: var(--bj-surface-2);
    box-shadow: 0 0 0 2px var(--bj-focus-ring);
  }

  .bj-tier-input::placeholder {
    color: var(--bj-muted);
  }

  .bj-tier-actions {
    display: grid;
    grid-template-columns: repeat(2, 30px);
    gap: 4px;
    align-self: center;
  }

  .bj-tier-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border-radius: 7px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-control-bg);
    color: var(--bj-text-2);
    font-size: 0.75rem;
    cursor: pointer;
    transition:
      background-color 110ms ease,
      border-color 110ms ease,
      color 110ms ease,
      opacity 110ms ease;
  }

  .bj-tier-icon-btn:hover:not(:disabled) {
    background: var(--bj-control-hover);
    border-color: var(--bj-hairline-strong);
    color: var(--bj-text);
  }

  .bj-tier-icon-btn.is-danger:hover:not(:disabled) {
    background: var(--bj-danger-bg);
    border-color: color-mix(in srgb, var(--bj-danger) 40%, transparent);
    color: var(--bj-danger);
  }

  .bj-tier-icon-btn:disabled {
    opacity: 0.34;
    cursor: not-allowed;
  }

  .bj-tier-toolbar {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
  }

  .bj-tier-toolbar-left {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .bj-tier-max-notice {
    font-size: 0.75rem;
    color: var(--bj-muted);
  }

  .bj-tier-encounter-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 220px;
  }

  .bj-tier-select.is-encounter {
    width: auto;
    min-width: 220px;
  }

  .bj-block-groups {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .bj-block-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
  }

  .bj-block-group-head {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--bj-hairline);
  }

  .bj-block-group-title {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--bj-text);
  }

  .bj-block-group-title i {
    font-size: 0.8125rem;
    color: var(--bj-muted);
  }

  .bj-block-group-title h3 {
    margin: 0;
    font-size: 0.9rem;
    font-weight: 700;
  }

  .bj-block-override-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 18px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--bj-control-hover);
    font-size: 0.6875rem;
    font-weight: 700;
    color: var(--bj-text);
  }

  .bj-block-group-hint {
    margin: 0;
    font-size: 0.74rem;
    color: var(--bj-muted);
  }

  .bj-block-rows {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .bj-block-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 5px 8px;
    border-radius: 7px;
    transition: background-color 110ms ease;
  }

  .bj-block-row:hover {
    background: var(--bj-control-bg);
  }

  .bj-block-row.is-child {
    padding-left: 20px;
  }

  .bj-block-row-label {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--bj-text);
    min-width: 0;
  }

  .bj-block-row.is-never .bj-block-row-label {
    color: var(--bj-muted);
  }

  .bj-block-dot {
    flex: 0 0 auto;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--bj-accent);
  }

  .bj-tier-select.is-block {
    flex: 0 0 auto;
    width: 196px;
    height: 30px;
    font-size: 0.78rem;
  }

  .bj-tiers-footer {
    z-index: 2;
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding-top: 12px;
    border-top: 1px solid var(--bj-hairline);
  }

  .bj-tiers-secondary-btn,
  .bj-tiers-primary-btn {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    width: auto;
    min-width: max-content;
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
      opacity 120ms ease;
  }

  .bj-tiers-secondary-btn {
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-text);
  }

  .bj-tiers-secondary-btn:hover:not(:disabled) {
    background: var(--bj-control-hover);
  }

  .bj-tiers-primary-btn {
    border: 1px solid transparent;
    background: var(--bj-accent);
    color: var(--bj-accent-ink);
  }

  .bj-tiers-primary-btn:hover:not(:disabled) {
    opacity: 0.9;
  }

  .bj-tiers-secondary-btn:disabled,
  .bj-tiers-primary-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .bj-tiers-shell :is(button):focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 2px;
  }

  @container bestiary-window (max-width: 640px) {
    .bj-tiers-shell {
      padding: 14px 14px 12px;
    }

    .bj-tiers-header {
      flex-direction: column;
      align-items: stretch;
    }

    .bj-tier-card {
      grid-template-columns: 38px minmax(0, 1fr);
    }

    .bj-tier-actions {
      grid-column: 1 / -1;
      grid-template-columns: repeat(4, 30px);
    }

    .bj-tier-row-top {
      grid-template-columns: minmax(0, 1fr);
    }

    .bj-block-row {
      flex-direction: column;
      align-items: stretch;
    }

    .bj-tier-select.is-block {
      width: 100%;
    }
  }
</style>
