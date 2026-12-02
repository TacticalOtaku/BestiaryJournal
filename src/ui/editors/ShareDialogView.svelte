<script>
  import { untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import SortSelect from "../shared/SortSelect.svelte";
  import { DEFAULT_GLOW_DARK, DEFAULT_GLOW_LIGHT } from "../home/ambient-color.js";

  let { context, app } = $props();

  function t(key) {
    return globalThis.game?.i18n?.localize?.(key) ?? key;
  }

  function format(key, data) {
    return globalThis.game?.i18n?.format?.(key, data) ?? key;
  }

  let rootEl = $state(null);

  const initContext = untrack(() => context ?? {});
  const selectedIds = new SvelteSet();
  let selectedTier = $state(initContext.senderTier ?? 1);
  let submitting = $state(false);

  const recipients = $derived(context?.recipients ?? []);
  const tierOptions = $derived(
    (context?.tierOptions ?? []).map((item) => ({
      value: item.value,
      label: item.label,
    })),
  );

  const ambientStyle = $derived.by(() => {
    const isLight = Boolean(rootEl?.closest?.('[data-theme="parchment"], .theme-light'));
    const rgb = isLight ? DEFAULT_GLOW_LIGHT : DEFAULT_GLOW_DARK;
    return `--glow-r: ${Math.round(rgb.r)}; --glow-g: ${Math.round(rgb.g)}; --glow-b: ${Math.round(rgb.b)}; --glow-a: ${rgb.a};`;
  });

  const allSelected = $derived(
    recipients.length > 0 && recipients.every((user) => selectedIds.has(user.id)),
  );
  const canSubmit = $derived(!submitting && selectedIds.size > 0);

  function toggleRecipient(userId) {
    if (selectedIds.has(userId)) {
      selectedIds.delete(userId);
    } else {
      selectedIds.add(userId);
    }
  }

  function selectAll() {
    for (const user of recipients) {
      selectedIds.add(user.id);
    }
  }

  function clearSelection() {
    selectedIds.clear();
  }

  function handleCancel() {
    if (submitting) return;
    app?.cancelShare?.() ?? app?.close?.();
  }

  function handleSubmit() {
    if (!canSubmit) return;
    submitting = true;
    app?.submitShare?.({
      userIds: [...selectedIds],
      tier: Number(selectedTier),
    });
  }
</script>

<div bind:this={rootEl} class="bj-share-shell" style={ambientStyle}>
  <div class="bj-share-glow" aria-hidden="true"></div>

  <header class="bj-share-header">
    {#if context?.creatureName}
      <div class="bj-share-kicker">{context.creatureName}</div>
    {/if}
    <h2 class="bj-share-title">{t("BESTIARY.Share.Title")}</h2>
    <p class="bj-share-lead">
      {format("BESTIARY.Share.Lead", { name: context?.creatureName ?? "" })}
    </p>
  </header>

  <div class="bj-share-sections">
    <section class="bj-share-card is-recipients">
      {#if recipients.length > 1}
        <div class="bj-share-toolbar">
          <span class="bj-share-count">{selectedIds.size} / {recipients.length}</span>
          <div class="bj-share-toolbar-actions">
            <button
              type="button"
              class="bj-share-mini-btn"
              disabled={submitting || allSelected}
              onclick={selectAll}
            >
              {t("BESTIARY.SelectAll")}
            </button>
            <button
              type="button"
              class="bj-share-mini-btn"
              disabled={submitting || selectedIds.size === 0}
              onclick={clearSelection}
            >
              {t("BESTIARY.ClearAll")}
            </button>
          </div>
        </div>
      {/if}

      <div class="bj-share-list bestiary-scrollable">
        {#each recipients as user (user.id)}
          {@const checked = selectedIds.has(user.id)}
          <label class={["bj-share-row", { "is-selected": checked }]}>
            <input
              type="checkbox"
              name="recipient"
              value={user.id}
              {checked}
              disabled={submitting}
              onchange={() => toggleRecipient(user.id)}
            />

            <span class="bj-share-avatar">
              {#if user.avatar}
                <img src={user.avatar} alt="" />
              {:else}
                <i class="fa-solid fa-user" aria-hidden="true"></i>
              {/if}
            </span>

            <span class="bj-share-user">
              <span
                class="bj-share-dot"
                style={`--user-color: ${user.color || "var(--bj-muted)"};`}
                aria-hidden="true"
              ></span>
              <span class="bj-share-name">{user.name}</span>
            </span>

            <span class="bj-share-tier-badge">
              {#if user.tierIcon}
                <i class={`fa-solid ${user.tierIcon}`} aria-hidden="true"></i>
              {/if}
              <span>{user.tierLabel}</span>
            </span>
          </label>
        {/each}
      </div>
    </section>

    <section class="bj-share-card is-tier">
      <div class="bj-share-field">
        <span class="bj-share-label">{t("BESTIARY.Share.TierLabel")}</span>
        <SortSelect
          bind:value={selectedTier}
          options={tierOptions}
          ariaLabel={t("BESTIARY.Share.TierLabel")}
          align="left"
          fullWidth={true}
          openUp={true}
          disabled={submitting}
        />
      </div>

      <p class="bj-share-note">{t("BESTIARY.Share.CapNote")}</p>
    </section>
  </div>

  <footer class="bj-share-footer">
    <button
      type="button"
      class="bj-share-secondary-btn"
      disabled={submitting}
      onclick={handleCancel}
    >
      <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      <span>{t("BESTIARY.Cancel")}</span>
    </button>

    <button
      type="button"
      class="bj-share-primary-btn"
      disabled={!canSubmit}
      onclick={handleSubmit}
    >
      <i class="fa-solid fa-share-nodes" aria-hidden="true"></i>
      <span>{t("BESTIARY.Share.Confirm")}</span>
    </button>
  </footer>
</div>

<style>
  .bj-share-shell {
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
    --bj-control-bg: rgb(255 255 255 / 4%);
    --bj-control-hover: rgb(255 255 255 / 8%);
    --bj-accent: #e6e2d8;
    --bj-accent-ink: #12151d;
    --bj-row-selected-bg: rgb(242 236 224 / 8%);
    --bj-row-selected-border: rgb(242 236 224 / 26%);
    --bj-sort-height: 36px;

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

  :global([data-theme="parchment"]) .bj-share-shell,
  :global(.theme-light) .bj-share-shell {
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
    --bj-control-bg: rgb(28 25 21 / 4%);
    --bj-control-hover: rgb(28 25 21 / 8%);
    --bj-accent: #1c1915;
    --bj-accent-ink: #f4efe6;
    --bj-row-selected-bg: rgb(28 25 21 / 7%);
    --bj-row-selected-border: rgb(28 25 21 / 26%);
  }

  .bj-share-glow {
    position: absolute;
    inset: 0 0 auto 0;
    height: 180px;
    z-index: 0;
    pointer-events: none;
    background: radial-gradient(
      68% 100% at 50% 0%,
      rgb(var(--glow-r, 168) var(--glow-g, 174) var(--glow-b, 190) / var(--glow-a, 0.11)),
      transparent 78%
    );
  }

  .bj-share-header,
  .bj-share-sections,
  .bj-share-footer {
    position: relative;
  }

  .bj-share-header {
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .bj-share-kicker {
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--bj-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-share-title {
    margin: 0;
    font-size: 1.375rem;
    font-weight: 700;
    line-height: 1.15;
    letter-spacing: -0.02em;
    color: var(--bj-text);
  }

  .bj-share-lead {
    margin: 2px 0 0;
    font-size: 0.8125rem;
    line-height: 1.45;
    color: var(--bj-muted);
  }

  .bj-share-sections {
    z-index: 10;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .bj-share-card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
  }

  .bj-share-card.is-recipients {
    z-index: 10;
  }

  .bj-share-card.is-tier {
    z-index: 30;
    overflow: visible;
  }

  .bj-share-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .bj-share-count {
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--bj-muted);
  }

  .bj-share-toolbar-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .bj-share-mini-btn {
    display: inline-flex;
    align-items: center;
    height: 26px;
    padding: 0 9px;
    border-radius: 6px;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-text-2);
    font-size: 0.72rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color 120ms ease,
      color 120ms ease,
      opacity 120ms ease;
  }

  .bj-share-mini-btn:hover:not(:disabled) {
    background: var(--bj-control-hover);
    color: var(--bj-text);
  }

  .bj-share-mini-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .bj-share-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 240px;
    overflow-y: auto;
    padding-right: 2px;
    scrollbar-width: thin;
  }

  .bj-share-row {
    display: grid;
    grid-template-columns: auto 34px minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 7px 10px;
    border-radius: 9px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-control-bg);
    cursor: pointer;
    transition:
      background-color 110ms ease,
      border-color 110ms ease;
  }

  .bj-share-row:hover {
    background: var(--bj-control-hover);
  }

  .bj-share-row.is-selected {
    background: var(--bj-row-selected-bg);
    border-color: var(--bj-row-selected-border);
  }

  .bj-share-row input[type="checkbox"] {
    margin: 0;
  }

  .bj-share-avatar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-surface-2);
    color: var(--bj-muted);
    font-size: 0.85rem;
    flex-shrink: 0;
  }

  .bj-share-avatar img {
    display: block;
    width: 100%;
    height: 100%;
    max-width: 100%;
    max-height: 100%;
    object-fit: cover;
  }

  .bj-share-user {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }

  .bj-share-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--user-color);
    flex-shrink: 0;
  }

  .bj-share-name {
    font-size: 0.84375rem;
    font-weight: 600;
    color: var(--bj-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-share-tier-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 24px;
    padding: 0 9px;
    border-radius: 999px;
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-surface-2);
    color: var(--bj-text-2);
    font-size: 0.72rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .bj-share-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .bj-share-label {
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--bj-muted);
  }

  .bj-share-note {
    margin: 0;
    font-size: 0.75rem;
    line-height: 1.45;
    color: var(--bj-muted);
  }

  .bj-share-footer {
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding-top: 12px;
    border-top: 1px solid var(--bj-hairline);
  }

  .bj-share-secondary-btn,
  .bj-share-primary-btn {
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
      opacity 120ms ease;
  }

  .bj-share-secondary-btn {
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-text);
  }

  .bj-share-secondary-btn:hover:not(:disabled) {
    background: var(--bj-control-hover);
  }

  .bj-share-primary-btn {
    border: 1px solid transparent;
    background: var(--bj-accent);
    color: var(--bj-accent-ink);
  }

  .bj-share-primary-btn:hover:not(:disabled) {
    opacity: 0.9;
  }

  .bj-share-secondary-btn:disabled,
  .bj-share-primary-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .bj-share-shell :is(button, input[type="checkbox"]):focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 2px;
  }

  @container bestiary-window (max-width: 440px) {
    .bj-share-shell {
      padding: 14px 14px 12px;
    }

    .bj-share-row {
      grid-template-columns: auto 30px minmax(0, 1fr);
    }

    .bj-share-avatar {
      width: 30px;
      height: 30px;
    }

    .bj-share-tier-badge {
      grid-column: 2 / -1;
      justify-self: start;
    }

    .bj-share-footer {
      flex-wrap: wrap;
    }
  }
</style>
