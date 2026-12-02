<script>
  let {
    value = $bindable(""),
    options = [],
    ariaLabel = "",
    onChange = null,
    align = "right",
    disabled = false,
    fullWidth = false,
    openUp = false,
  } = $props();

  let open = $state(false);
  let wrapEl = $state(null);
  let triggerEl = $state(null);

  const selectedOption = $derived(
    options.find((opt) => String(opt.value) === String(value)) ?? options[0] ?? { value: "", label: "" },
  );

  function selectValue(nextVal) {
    const changed = String(value) !== String(nextVal);
    value = nextVal;
    open = false;
    if (changed) onChange?.(nextVal);
    triggerEl?.focus();
  }

  function handleWindowPointerDown(event) {
    if (!open || !wrapEl) return;
    if (!wrapEl.contains(event.target)) {
      open = false;
    }
  }

  function handleKeydown(event) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      open = false;
      triggerEl?.focus();
      return;
    }

    if (!options.length) return;
    const currentIndex = Math.max(
      0,
      options.findIndex((opt) => String(opt.value) === String(value)),
    );

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        open = true;
        return;
      }
      const next = options[(currentIndex + 1) % options.length];
      value = next.value;
      onChange?.(next.value);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        open = true;
        return;
      }
      const prev = options[(currentIndex - 1 + options.length) % options.length];
      value = prev.value;
      onChange?.(prev.value);
    } else if ((event.key === "Enter" || event.key === " ") && open) {
      event.preventDefault();
      open = false;
    }
  }
</script>

<svelte:window onpointerdown={handleWindowPointerDown} />

<div bind:this={wrapEl} class={["bj-sort-select", { "is-full-width": fullWidth }]}>
  <button
    bind:this={triggerEl}
    type="button"
    class={["bj-sort-trigger", { "is-open": open }]}
    {disabled}
    aria-haspopup="listbox"
    aria-expanded={open ? "true" : "false"}
    aria-label={ariaLabel}
    onkeydown={handleKeydown}
    onclick={() => !disabled && (open = !open)}
  >
    <span class="bj-sort-trigger-label">{selectedOption.label}</span>
    <i class={["fa-solid fa-chevron-down bj-sort-chevron", { "is-rotated": open }]} aria-hidden="true"></i>
  </button>

  {#if open}
    <div
      class={["bj-sort-menu", align === "left" ? "align-left" : "align-right", { "is-open-up": openUp }]}
      role="listbox"
      aria-label={ariaLabel}
      tabindex="-1"
      onkeydown={handleKeydown}
    >
      {#each options as option (option.value)}
        {@const selected = String(option.value) === String(value)}
        <button
          type="button"
          role="option"
          aria-selected={selected ? "true" : "false"}
          class={["bj-sort-option", { "is-selected": selected }]}
          onclick={() => selectValue(option.value)}
        >
          <span class="bj-sort-option-label">{option.label}</span>
          {#if selected}
            <i class="fa-solid fa-check bj-sort-check" aria-hidden="true"></i>
          {/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  @keyframes bj-sort-in {
    from {
      opacity: 0;
      transform: translateY(-4px) scale(0.985);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }

  .bj-sort-select {
    position: relative;
    display: inline-flex;
    align-items: center;
  }

  .bj-sort-select.is-full-width {
    display: flex;
    width: 100%;
    min-width: 0;
  }

  .bj-sort-trigger {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    height: var(--bj-sort-height, 28px);
    margin: 0;
    padding: 0 10px;
    border: 1px solid var(--bj-hairline-strong, rgb(242 236 224 / 15%));
    border-radius: 7px;
    background: var(--bj-control-bg, rgb(255 255 255 / 3.5%));
    color: var(--bj-text, #f0ede6);
    font-family: inherit;
    font-size: 0.75rem;
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color 120ms ease,
      border-color 120ms ease,
      transform 80ms ease;
  }

  .bj-sort-select.is-full-width .bj-sort-trigger {
    width: 100%;
    min-width: 0;
  }

  .bj-sort-trigger:hover {
    background: var(--bj-control-hover, rgb(255 255 255 / 7%));
  }

  .bj-sort-trigger.is-open {
    background: var(--bj-elevated, #222633);
    border-color: var(--bj-focus-border, rgb(242 236 224 / 36%));
  }

  .bj-sort-trigger:focus-visible {
    outline: 2px solid var(--bj-focus-border, rgb(242 236 224 / 36%));
    outline-offset: 1px;
  }

  .bj-sort-trigger:active {
    transform: scale(0.98);
  }

  .bj-sort-trigger-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-sort-chevron {
    flex: 0 0 auto;
    font-size: 0.6rem;
    color: var(--bj-muted, #8e8c87);
    transition: transform 150ms cubic-bezier(0.16, 1, 0.3, 1);
  }

  .bj-sort-chevron.is-rotated {
    transform: rotate(180deg);
  }

  .bj-sort-menu {
    position: absolute;
    top: calc(100% + 5px);
    z-index: 60;
    min-width: max(100%, 190px);
    max-height: 260px;
    overflow-y: auto;
    margin: 0;
    padding: 5px;
    list-style: none;
    border: 1px solid rgb(242 236 224 / 14%);
    border-radius: 10px;
    background: rgb(18 21 29 / 97%);
    backdrop-filter: blur(12px);
    box-shadow:
      0 1px 0 rgb(255 255 255 / 5%) inset,
      0 16px 36px rgb(0 0 0 / 56%);
    animation: bj-sort-in 120ms cubic-bezier(0.16, 1, 0.3, 1);
  }

  .bj-sort-menu.align-right {
    right: 0;
  }

  .bj-sort-menu.align-left {
    left: 0;
  }

  .bj-sort-menu.is-open-up {
    top: auto;
    bottom: calc(100% + 5px);
  }

  .bj-sort-select.is-full-width .bj-sort-menu {
    min-width: 100%;
    max-width: 100%;
  }

  :global([data-theme="parchment"]) .bj-sort-menu,
  :global(.theme-light) .bj-sort-menu {
    border-color: rgb(28 25 21 / 14%);
    background: rgb(244 239 230 / 98%);
    box-shadow:
      0 1px 0 rgb(255 255 255 / 60%) inset,
      0 14px 32px rgb(28 25 21 / 16%);
  }

  .bj-sort-option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
    height: 30px;
    margin: 0;
    padding: 0 9px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--bj-text, #f0ede6);
    font-family: inherit;
    font-size: 0.76rem;
    font-weight: 500;
    line-height: 1;
    text-align: left;
    cursor: pointer;
    transition: background-color 110ms ease;
  }

  .bj-sort-option:hover,
  .bj-sort-option:focus-visible {
    background: var(--bj-control-hover, rgb(255 255 255 / 8%));
    outline: none;
  }

  .bj-sort-option.is-selected {
    background: var(--bj-elevated, #222633);
    font-weight: 600;
  }

  .bj-sort-option-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bj-sort-check {
    flex: 0 0 auto;
    font-size: 0.65rem;
    color: var(--bj-muted, #8e8c87);
  }

  @media (prefers-reduced-motion: reduce) {
    .bj-sort-menu {
      animation: none;
    }
  }
</style>
