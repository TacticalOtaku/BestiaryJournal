import js from "@eslint/js";
import svelte from "eslint-plugin-svelte";
import globals from "globals";
import svelteConfig from "./svelte.config.js";

/** Globals Foundry VTT and the dnd5e system put on window; modules read them, never assign them. */
const foundryGlobals = Object.fromEntries(
  [
    "foundry",
    "game",
    "ui",
    "canvas",
    "Hooks",
    "CONFIG",
    "CONST",
    "Handlebars",
    "fromUuid",
    "fromUuidSync",
    "ChatMessage",
    "Roll",
    "Actor",
    "Item",
    "socketlib",
    "dnd5e",
    "JournalEntry",
  ].map((name) => [name, "readonly"]),
);

export default [
  { ignores: ["build/", "dist/", "node_modules/", "docs/"] },
  js.configs.recommended,
  ...svelte.configs["flat/recommended"],
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.browser, ...foundryGlobals },
    },
    rules: {
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-script-url": "error",
      "no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", caughtErrors: "none", ignoreRestSiblings: true },
      ],
    },
  },
  {
    files: ["src/**/*.svelte", "src/**/*.svelte.js"],
    languageOptions: {
      parserOptions: {
        svelteConfig,
      },
    },
    rules: {
      // Foundry enriches note HTML with TextEditor.enrichHTML before passing it to Svelte views.
      "svelte/no-at-html-tags": "off",
    },
  },
  {
    files: ["tests/**", "tools/**", "*.config.js"],
    languageOptions: { globals: { ...globals.node } },
  },
];
