const svelteViews = new Map();

/** Register a mount function `(target, initialProps) => { update, destroy }` for a Foundry view key. */
export function registerSvelteView(key, mountFn) {
  if (typeof key !== "string" || !key) throw new Error("Svelte view key must be a non-empty string.");
  if (typeof mountFn !== "function") throw new Error("Svelte view mountFn must be a function.");
  svelteViews.set(key, mountFn);
}

/** Retrieve the registered mount function for a view key, or `null` in Node/headless test runs. */
export function getSvelteView(key) {
  return svelteViews.get(key) ?? null;
}

/** Return whether a Svelte mount function is registered for `key`. */
export function hasSvelteView(key) {
  return svelteViews.has(key);
}

/** Clear all registered Svelte views (intended for unit tests). */
export function clearSvelteViews() {
  svelteViews.clear();
}

/** Build the `_renderHTML` payload for a Svelte view, or an empty element in headless tests. */
export function renderSvelteHTML(key, context) {
  const mountFn = getSvelteView(key);
  if (mountFn) return { __bjSvelte: true, mountFn, context };
  return document.createElement("div");
}

/** Mount, update, or tear down a Svelte view inside an ApplicationV2 content container. */
export function replaceSvelteHTML(app, result, content) {
  if (result?.__bjSvelte) {
    if (!app._svelteHost || !app._svelteHost.isConnected || app._svelteHost.parentElement !== content) {
      app._svelteMount?.destroy();
      app._svelteMount = null;
      content.replaceChildren();
      const host = document.createElement("div");
      host.className = "bj-svelte-host";
      host.style.display = "contents";
      content.appendChild(host);
      app._svelteHost = host;
      app._svelteMount = result.mountFn(host, { context: result.context, app });
    } else {
      app._svelteMount.update({ context: result.context, app });
    }
    return;
  }
  destroySvelteView(app);
  if (result instanceof HTMLElement) content.replaceChildren(result);
}

/** Destroy any mounted Svelte view and clear host references. */
export function destroySvelteView(app) {
  if (app._svelteMount) {
    app._svelteMount.destroy();
    app._svelteMount = null;
  }
  app._svelteHost?.remove?.();
  app._svelteHost = null;
}
