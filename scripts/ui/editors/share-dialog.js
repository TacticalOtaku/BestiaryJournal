import { stampTheme } from "../../foundry/theme-root.js";
import { destroySvelteView, renderSvelteHTML, replaceSvelteHTML } from "../shared/svelte-bridge.js";

let CachedShareDialog = null;

/**
 * Lazily defines the ApplicationV2 class so pure Node unit tests importing
 * `knowledge-ui.js` do not require `globalThis.foundry` at module load time.
 */
function getShareDialogClass() {
  if (CachedShareDialog) return CachedShareDialog;
  const { ApplicationV2 } = foundry.applications.api;

  CachedShareDialog = class BestiaryShareDialog extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: "bestiary-share-dialog-{id}",
      classes: ["bestiary-journal", "bestiary-app", "bestiary-share-dialog"],
      window: { title: "BESTIARY.Share.Title", icon: "fa-solid fa-share-nodes", resizable: true },
      position: { width: 500, height: "auto" },
    };

    constructor(options = {}) {
      super({ ...options, uniqueId: options.uniqueId ?? foundry.utils.randomID(16) });
      this._payload = {
        creatureName: options.creatureName ?? "",
        senderTier: Number(options.senderTier) || 1,
        recipients: Array.isArray(options.recipients) ? options.recipients : [],
        tierOptions: Array.isArray(options.tierOptions) ? options.tierOptions : [],
      };
      this._onResolve = typeof options.onResolve === "function" ? options.onResolve : null;
      this._svelteMount = null;
      this._svelteHost = null;
    }

    async _prepareContext() {
      return this._payload;
    }

    _renderHTML(context) {
      return renderSvelteHTML("bestiary-share-dialog", context);
    }

    _replaceHTML(result, content) {
      return replaceSvelteHTML(this, result, content);
    }

    _onRender(context, options) {
      super._onRender(context, options);
      stampTheme(this.element);
    }

    submitShare(selection) {
      this._resolve(selection ?? null);
      return this.close();
    }

    cancelShare() {
      this._resolve(null);
      return this.close();
    }

    _resolve(value) {
      const callback = this._onResolve;
      this._onResolve = null;
      callback?.(value);
    }

    _onClose(options) {
      this._resolve(null);
      destroySvelteView(this);
      return super._onClose(options);
    }
  };

  return CachedShareDialog;
}

/**
 * Open the share dialog and resolve with `{ userIds, tier }` when confirmed
 * or `null` when dismissed/cancelled.
 */
export function promptShareDialog(payload = {}) {
  const ShareDialog = getShareDialogClass();
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const dialog = new ShareDialog({ ...payload, onResolve: finish });
    dialog.render(true);
  });
}
