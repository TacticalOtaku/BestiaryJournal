<script>
  import { onMount, untrack } from "svelte";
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
  let nameInputEl = $state(null);

  const initContext = untrack(() => context ?? {});
  let name = $state(initContext.name ?? "");
  let image = $state(initContext.image ?? "");
  let hidden = $state(Boolean(initContext.hidden));
  let brokenSrc = $state("");

  const saving = $derived(Boolean(context?.saving));
  const hasVisibleImage = $derived(Boolean(image) && brokenSrc !== image);

  let asyncGlow = $state({ src: "", color: null });
  const cachedGlow = $derived(getCachedCoverGlowColor(image));

  $effect(() => {
    const src = image;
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
    cachedGlow ?? (asyncGlow.src === image ? asyncGlow.color : null),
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

  onMount(() => {
    nameInputEl?.focus();
  });

  function handlePickImage() {
    if (saving) return;
    app?.pickImage?.(image, (picked) => {
      image = picked ?? "";
      brokenSrc = "";
    });
  }

  function handleClearImage() {
    if (saving) return;
    image = "";
    brokenSrc = "";
  }

  function handleSave(event) {
    event?.preventDefault?.();
    if (saving) return;
    app?.saveTile?.({ name, image, hidden });
  }
</script>

<form bind:this={rootEl} class="bj-tile-shell" onsubmit={handleSave}>
  <div class="bj-tile-glow" style={ambientStyle} aria-hidden="true"></div>

  <div class="bj-tile-grid">
    <div class={["bj-tile-preview", "bestiary-frame", { "is-empty": !hasVisibleImage }]}>
      {#if hasVisibleImage}
        <img src={image} alt="" onerror={() => (brokenSrc = image)} />
      {:else}
        <div class="bj-tile-empty" aria-hidden="true">
          <i class="fa-solid fa-book-journal-whills"></i>
        </div>
      {/if}

      <div class="bj-tile-preview-actions">
        <button
          type="button"
          class="bj-tile-pick-btn"
          disabled={saving}
          data-tooltip={t(context?.imageLabel)}
          aria-label={t(context?.imageLabel)}
          onclick={handlePickImage}
        >
          <i class="fa-solid fa-image" aria-hidden="true"></i>
          <span>{t("BESTIARY.Home.CoverAction")}</span>
        </button>

        {#if image}
          <button
            type="button"
            class="bj-tile-clear-btn"
            disabled={saving}
            data-tooltip={t("BESTIARY.Entry.ClearImage")}
            aria-label={t("BESTIARY.Entry.ClearImage")}
            onclick={handleClearImage}
          >
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        {/if}
      </div>
    </div>

    <div class="bj-tile-fields">
      <section class="bj-tile-card">
        <div class="bj-tile-field">
          <label class="bj-tile-label" for={`${context?.fieldId ?? "bestiary-tile-editor"}-name`}>
            {t(context?.nameLabel)}
          </label>
          <input
            bind:this={nameInputEl}
            id={`${context?.fieldId ?? "bestiary-tile-editor"}-name`}
            type="text"
            class="bj-tile-input"
            bind:value={name}
            placeholder={t(context?.nameLabel)}
            disabled={saving}
            required
          />
          <p class="bj-tile-hint">{t(context?.hint)}</p>
        </div>
      </section>

      <label class="bj-tile-toggle-row">
        <input type="checkbox" bind:checked={hidden} disabled={saving} />
        <span class="bj-tile-toggle-title">
          <i class="fa-solid fa-eye-slash" aria-hidden="true"></i>
          <span>{t("BESTIARY.HiddenFromPlayers")}</span>
        </span>
      </label>
    </div>
  </div>

  <footer class="bj-tile-footer">
    <button
      type="button"
      class="bj-tile-secondary-btn"
      disabled={saving}
      onclick={() => app?.close?.()}
    >
      {t("BESTIARY.Cancel")}
    </button>

    <button type="submit" class="bj-tile-primary-btn" disabled={saving}>
      {#if saving}
        <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
      {:else}
        <i class="fa-solid fa-check" aria-hidden="true"></i>
      {/if}
      <span>{t("BESTIARY.Save")}</span>
    </button>
  </footer>
</form>

<style>
  .bj-tile-shell {
    --bj-canvas-bg: #0b0d12;
    --bj-surface: #12151d;
    --bj-surface-2: #171b26;
    --bj-text: #f0ede6;
    --bj-muted: #8e8c87;
    --bj-hairline: rgb(242 236 224 / 9%);
    --bj-hairline-strong: rgb(242 236 224 / 16%);
    --bj-focus-border: rgb(242 236 224 / 38%);
    --bj-focus-ring: rgb(242 236 224 / 12%);
    --bj-control-bg: rgb(255 255 255 / 4%);
    --bj-control-hover: rgb(255 255 255 / 8%);
    --bj-accent: #e6e2d8;
    --bj-accent-ink: #12151d;

    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 100%;
    padding: 18px 20px 16px;
    gap: 16px;
    background: var(--bj-canvas-bg);
    color: var(--bj-text);
    font-family: var(--suite-font-body, "Bestiary Onest", system-ui, sans-serif);
    overflow: hidden;
  }

  :global([data-theme="parchment"]) .bj-tile-shell,
  :global(.theme-light) .bj-tile-shell {
    --bj-canvas-bg: #f4efe6;
    --bj-surface: #ece6da;
    --bj-surface-2: #e4ddd0;
    --bj-text: #1c1915;
    --bj-muted: #665e53;
    --bj-hairline: rgb(28 25 21 / 10%);
    --bj-hairline-strong: rgb(28 25 21 / 18%);
    --bj-focus-border: rgb(28 25 21 / 38%);
    --bj-focus-ring: rgb(28 25 21 / 12%);
    --bj-control-bg: rgb(28 25 21 / 4%);
    --bj-control-hover: rgb(28 25 21 / 8%);
    --bj-accent: #1c1915;
    --bj-accent-ink: #f4efe6;
  }

  .bj-tile-glow {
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

  .bj-tile-grid,
  .bj-tile-footer {
    position: relative;
  }

  .bj-tile-grid {
    z-index: 2;
    display: grid;
    grid-template-columns: 164px minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }

  .bj-tile-preview {
    position: relative;
    height: auto;
    aspect-ratio: 3 / 4.25;
    border: 1px solid var(--bj-hairline-strong);
    border-radius: 12px;
    overflow: hidden;
    background: var(--bj-surface);
    box-shadow: 0 12px 26px rgb(0 0 0 / 34%);
  }

  .bj-tile-preview.is-empty {
    border-style: dashed;
    background: var(--bj-control-bg);
    box-shadow: none;
  }

  .bj-tile-empty {
    position: absolute;
    inset: 0 0 40px 0;
    display: grid;
    place-items: center;
    color: var(--bj-muted);
    font-size: 1.55rem;
    opacity: 0.45;
    pointer-events: none;
  }

  .bj-tile-preview img {
    width: 100%;
    height: 100%;
    border: 0;
    object-fit: cover;
    object-position: center;
    display: block;
  }

  .bj-tile-preview-actions {
    position: absolute;
    z-index: 3;
    inset: auto 8px 8px 8px;
    display: flex;
    gap: 6px;
  }

  .bj-tile-pick-btn,
  .bj-tile-clear-btn {
    height: 32px;
    margin: 0;
    padding: 0 10px;
    border: 1px solid rgb(242 236 224 / 22%);
    border-radius: 8px;
    background: rgb(11 13 18 / 84%);
    backdrop-filter: blur(8px);
    color: #f0ede6;
    font-family: inherit;
    font-size: 0.74rem;
    font-weight: 500;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    cursor: pointer;
    transition:
      background-color 140ms ease,
      border-color 140ms ease,
      transform 80ms ease;
  }

  .bj-tile-pick-btn {
    flex: 1;
    min-width: 0;
  }

  .bj-tile-pick-btn > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-tile-clear-btn {
    width: 32px;
    padding: 0;
    flex: 0 0 auto;
    color: #e49494;
  }

  .bj-tile-pick-btn:hover:not(:disabled),
  .bj-tile-clear-btn:hover:not(:disabled) {
    background: rgb(22 26 36 / 94%);
    border-color: rgb(242 236 224 / 36%);
  }

  .bj-tile-fields {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }

  .bj-tile-card {
    display: flex;
    flex-direction: column;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid var(--bj-hairline);
    background: var(--bj-surface);
  }

  .bj-tile-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .bj-tile-label {
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--bj-muted);
  }

  .bj-tile-input {
    width: 100%;
    height: 36px;
    margin: 0;
    padding: 0 11px;
    border: 1px solid var(--bj-hairline-strong);
    border-radius: 8px;
    background: var(--bj-control-bg);
    color: var(--bj-text);
    font-family: inherit;
    font-size: 0.84rem;
    font-weight: 500;
    line-height: 1;
    box-shadow: none;
    outline: none;
    transition:
      border-color 140ms ease,
      background-color 140ms ease,
      box-shadow 140ms ease;
  }

  .bj-tile-input:focus,
  .bj-tile-input:focus-visible {
    outline: none;
    border-color: var(--bj-focus-border);
    background: var(--bj-surface-2);
    box-shadow: 0 0 0 2px var(--bj-focus-ring);
  }

  .bj-tile-input::placeholder {
    color: var(--bj-muted);
    font-weight: 400;
  }

  .bj-tile-hint {
    margin: 0;
    color: var(--bj-muted);
    font-size: 0.74rem;
    line-height: 1.45;
    text-wrap: pretty;
  }

  .bj-tile-toggle-row {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 11px 13px;
    border: 1px solid var(--bj-hairline);
    border-radius: 10px;
    background: var(--bj-surface);
    color: var(--bj-text);
    font-family: inherit;
    font-size: 0.8125rem;
    font-weight: 500;
    cursor: pointer;
    transition:
      border-color 140ms ease,
      background-color 140ms ease;
  }

  .bj-tile-toggle-row:hover {
    background: var(--bj-control-hover);
    border-color: var(--bj-hairline-strong);
  }

  .bj-tile-toggle-title {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    color: var(--bj-text);
  }

  .bj-tile-toggle-title i {
    color: var(--bj-muted);
    font-size: 0.78rem;
  }

  .bj-tile-footer {
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding-top: 12px;
    border-top: 1px solid var(--bj-hairline);
  }

  .bj-tile-secondary-btn,
  .bj-tile-primary-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    width: auto;
    height: 34px;
    padding: 0 14px;
    border-radius: 7px;
    font-family: inherit;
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

  .bj-tile-secondary-btn {
    border: 1px solid var(--bj-hairline-strong);
    background: var(--bj-control-bg);
    color: var(--bj-text);
  }

  .bj-tile-secondary-btn:hover:not(:disabled) {
    background: var(--bj-control-hover);
  }

  .bj-tile-primary-btn {
    border: 1px solid transparent;
    background: var(--bj-accent);
    color: var(--bj-accent-ink);
  }

  .bj-tile-primary-btn:hover:not(:disabled) {
    opacity: 0.9;
  }

  .bj-tile-pick-btn:disabled,
  .bj-tile-clear-btn:disabled,
  .bj-tile-secondary-btn:disabled,
  .bj-tile-primary-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .bj-tile-shell :is(button, input[type="checkbox"]):focus-visible {
    outline: 2px solid var(--bj-focus-border);
    outline-offset: 2px;
  }

  @container bestiary-window (max-width: 460px) {
    .bj-tile-shell {
      padding: 14px 14px 12px;
    }

    .bj-tile-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
