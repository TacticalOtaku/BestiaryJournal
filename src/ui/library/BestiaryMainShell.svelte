<script>
  import { onMount, untrack } from "svelte";
  import gsap from "gsap";
  import { MOTION_SPEC, resolveMotionLevel } from "../../motion/motion-language.js";
  import CollectionsHomeView from "../home/CollectionsHomeView.svelte";
  import CollectionDetailView from "../collection/CollectionDetailView.svelte";
  import {
    DEFAULT_GLOW_DARK,
    DEFAULT_GLOW_LIGHT,
    getCachedCoverGlowColor,
    loadCoverGlowColor,
  } from "../home/ambient-color.js";

  let { context, app } = $props();

  let rootEl = $state(null);
  let ambientEl = $state(null);
  let stageEl = $state(null);

  let navDirection = "forward";
  let lastViewKey = null;

  const glowState = { ...DEFAULT_GLOW_DARK };

  const viewKey = $derived(
    context?.isCollection && context?.collection
      ? `collection:${context.collection.sectionId}`
      : "home",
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

  function setAmbientColor(color, alphaOverride = null) {
    if (!color) {
      tweenAmbientGlow(defaultGlow());
      return;
    }
    const alpha = alphaOverride ?? (isLightTheme() ? 0.28 : 0.44);
    tweenAmbientGlow({ r: color.r, g: color.g, b: color.b, a: alpha });
  }

  function handleOpenCollection(section) {
    if (!section?.id) return;
    navDirection = "forward";
    const cached = getCachedCoverGlowColor(section.image);
    if (cached) {
      setAmbientColor(cached);
    } else if (section.image) {
      loadCoverGlowColor(section.image).then((color) => {
        if (color) setAmbientColor(color);
      });
    }
    app?.openCollection?.(section.id);
  }

  function handleReturnHome() {
    navDirection = "back";
    setAmbientColor(null);
    app?.returnToHome?.();
  }

  $effect(() => {
    const currentKey = viewKey;
    const node = stageEl;
    if (!node) return;
    if (lastViewKey === null) {
      lastViewKey = currentKey;
      return;
    }
    if (lastViewKey === currentKey) return;
    lastViewKey = currentKey;

    const dir = untrack(() => navDirection);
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
          overwrite: "auto",
          clearProps: "opacity,visibility",
        },
      );
      return;
    }

    gsap.fromTo(
      node,
      { autoAlpha: 0, x: dir === "forward" ? 18 : -18 },
      {
        autoAlpha: 1,
        x: 0,
        duration: 0.24,
        ease: MOTION_SPEC.easeOut,
        overwrite: "auto",
        clearProps: "transform,opacity,visibility",
      },
    );
  });

  onMount(() => {
    Object.assign(glowState, defaultGlow());
    applyGlowVars();
    return () => {
      gsap.killTweensOf(glowState);
      if (stageEl) gsap.killTweensOf(stageEl);
    };
  });
</script>

<div bind:this={rootEl} class="bj-app-shell">
  <div bind:this={ambientEl} class="bj-ambient-glow" aria-hidden="true"></div>
  <div bind:this={stageEl} class="bj-view-stage">
    {#if context?.isCollection && context?.collection}
      <CollectionDetailView
        collection={context.collection}
        isGM={context.isGM}
        {app}
        onBack={handleReturnHome}
        onAmbientChange={setAmbientColor}
      />
    {:else}
      <CollectionsHomeView
        sections={context?.sections ?? []}
        isGM={context?.isGM ?? false}
        {app}
        onOpenCollection={handleOpenCollection}
        onAmbientChange={setAmbientColor}
      />
    {/if}
  </div>
</div>

<style>
  .bj-app-shell {
    --bj-canvas-bg: #0b0d12;
    --bj-surface: #12151d;
    --bj-sunken: #090b10;
    --bj-elevated: #222633;
    --bj-text: #f0ede6;
    --bj-muted: #8e8c87;
    --bj-eyebrow: #9a968e;
    --bj-hairline: rgb(242 236 224 / 8%);
    --bj-hairline-strong: rgb(242 236 224 / 15%);
    --bj-focus-border: rgb(242 236 224 / 36%);
    --bj-focus-ring: rgb(242 236 224 / 22%);
    --bj-inner-frame: rgb(242 236 224 / 9%);
    --bj-control-bg: rgb(255 255 255 / 3.5%);
    --bj-control-hover: rgb(255 255 255 / 7%);
    --bj-poster-shadow: 0 18px 34px rgb(0 0 0 / 42%);
    --bj-poster-shadow-hover: 0 22px 40px rgb(0 0 0 / 54%);
    --bj-track-bg: rgb(242 236 224 / 14%);
    --bj-bar-complete: #63c393;
    --bj-bar-high: #d4a259;
    --bj-bar-mid: #63b3c2;
    --bj-bar-low: #9b82e8;

    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    color: var(--bj-text);
    font-family: var(--suite-font-body, "Bestiary Onest", system-ui, sans-serif);
    background: var(--bj-canvas-bg);
    overflow: hidden;
  }

  :global([data-theme="parchment"]) .bj-app-shell,
  :global(.theme-light) .bj-app-shell {
    --bj-canvas-bg: #f4efe6;
    --bj-surface: #ece6da;
    --bj-sunken: #e4ddd0;
    --bj-elevated: #faf7f1;
    --bj-text: #1c1915;
    --bj-muted: #5b544b;
    --bj-eyebrow: #5b544b;
    --bj-hairline: rgb(28 25 21 / 10%);
    --bj-hairline-strong: rgb(28 25 21 / 18%);
    --bj-focus-border: rgb(28 25 21 / 38%);
    --bj-focus-ring: rgb(28 25 21 / 20%);
    --bj-inner-frame: rgb(255 250 242 / 24%);
    --bj-control-bg: rgb(28 25 21 / 4%);
    --bj-control-hover: rgb(28 25 21 / 8%);
    --bj-poster-shadow: 0 14px 28px rgb(28 25 21 / 16%);
    --bj-poster-shadow-hover: 0 18px 34px rgb(28 25 21 / 24%);
  }

  .bj-ambient-glow {
    position: absolute;
    inset: 0 0 auto 0;
    height: 340px;
    z-index: 0;
    pointer-events: none;
    background: radial-gradient(
      70% 100% at 50% 0%,
      rgb(var(--glow-r, 168) var(--glow-g, 174) var(--glow-b, 190) / var(--glow-a, 0.11)),
      transparent 76%
    );
  }

  .bj-view-stage {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
  }
</style>
