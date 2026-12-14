# Bestiary Journal architecture

A map of the code for anyone extending it. Supported platform: Foundry VTT 14.371, dnd5e 6.1.2.

## Layers

```text
scripts/
  main.js            composition root: menus, refresh coalescing, lifecycle hooks
  core/              pure logic — no game/ui/Hooks access, unit tested in plain Node
    research-model.js    knowledge tiers: blocks, thresholds, visibility of blocks and single items
    bestiary-schema.js   schema normalization and empty-state factories (data, knowledge, social)
    snapshot-import.js   importing a bestiary snapshot, and the plan the GM confirms (the import run on a copy)
    bestiary-domain.js   selectors and the command reducer (re-exports bestiary-schema.js);
                         a viewer is always `{ id, isGM }`
    research-judge.js    GM-side research roll verdict (author, character owner, skill, freshness, DC)
    knowledge-lens.js    what one viewer (GM, player, party) knows of one creature; every page asks it
                         (thresholds across collections: docs/adr/0001)
    display-names.js     splitting display names
    image-framing.js     image framing and focal point
    theme.js             motion level resolution with OS and Foundry caps
    knowledge-progress.js  tier progress bars, tier rises, the "new to this viewer" rule
    collection-filter.js   search, filters and sort order of a collection window
    logger.js            the only console writer: "Bestiary Journal |" prefix, debug output behind the
                         client "debug" setting
  integrations/
    dnd5e.js         reading creature data and research checks from dnd5e 6.1.2 actors and ChatMessages
  foundry/           Foundry world stores, persistence, and runtime adapter
    foundry-runtime.js   adapter over Foundry globals (localize, fromUuid, enrichHTML, users, dialogs)
    theme-root.js        stamps data-theme and data-motion on every bestiary window
    settings.js          world/user/client settings and keybindings registration
    bestiary-store.js    world state, command relay to the authoritative GM over the module socket
    note-store.js        scoped JournalEntry / JournalEntryPage persistence for notes (GM, party, private)
    research-authority.js  GM-side check of a research roll
    research-skills.js, migrations.js, creature-display.js, client-preferences.js,
    command-feedback.js, sharing-window.js
    world/           higher-level world hooks and workflows built on the store
      creature-cache.js, encounter.js, journal-directory.js, knowledge-watch.js,
      research.js, transfer.js
  ui/                ApplicationV2 shells, chat UI, and view-model builders
    shared/          UI primitives shared across views and editors (svelte-bridge.js, ui-effects.js)
    editors/         modal and board ApplicationV2 wrappers for Svelte views (bulk-import,
                     bulk-research, entry-editor, knowledge-board, share-dialog, tier-settings, tile-editor)
    bestiary-app.js      unified library & collection window; collection-workspace.js collection controller (groups in section-model.js)
    creature-view.js     a creature's card (filtered statblock in creature-statblock.js)
    creature-rows.js     the creature rows of the library and of a collection, their count and progress
    creature-cards.js    view-model builder, name sort, and chat posting for creature cards
    chat-links.js        clickable creature links and per-viewer chat card hydration
    knowledge-ui.js      roster, sharing dialog, and tier actions
    comments.js          note channel view-model and submission
    actor-integration.js "Bestiary…" menus in Actor Directory, NPC sheet header, and Token HUD
    api.js               the public API `game.bestiaryJournal` (API.md)
src/
  main.js            Vite bundle entry importing scripts/main.js and registering Svelte 5 views
  motion/            GSAP 3 motion language (`motion-language.js`)
  ui/                Svelte 5 components and scoped styles (library, home, collection, creature, editors, shared)
```

The dependency direction is an acyclic hierarchy verified with `deslop-please`: `ui` → `ui/editors` → `ui/shared` → `foundry/world` → `foundry` → `integrations` → `core`. `core/` stays importable in plain Node, and `integrations/dnd5e.js` depends only on `core/logger.js`.

## World state and commands

World state splits structure and knowledge across `bestiaryData` (structure) and `bestiaryKnowledge` (player
knowledge), while notes live in hidden, permission-scoped `JournalEntry` / `JournalEntryPage` documents
(`foundry/note-store.js`): one GM-only store (`default: NONE`), one party store (`default: OBSERVER`) for shared
notes, and one private store per author (`default: NONE`, `[authorId]: OBSERVER`). On startup, `foundry/migrations.js`
upgrades legacy `4` "GM only" values via `tierSchemaVersion` (`NEVER_TIER = 100`), moves any leftover
`bestiarySocial` comments into these `JournalEntry` stores, and clears the setting. Each world
store carries a `revision`, while `researchTiers` stores customizable tier definitions (`REMAP_TIER_VALUES` atomically
shifts stored thresholds and knowledge on tier changes).

Changes are serialised through the authoritative active GM (`isAuthorityGm`). Player commands travel as a
server-persisted user flag that the GM clears after handling, so replaying a request changes nothing. The socket
message only names a request; it never carries authority by itself.

Whether a user may run a command is decided in one place, the reducer (`applyBestiaryCommand`): GM-only commands,
the sharing rules (from facts the store passes in) and the rights over creatures and notes. A refusal throws a
`BestiaryCommandError` with a localisation key that reaches the requester; a command that finds nothing left to
change (a note already deleted, a locked creature) changes nothing quietly. The store is transport only, and the
authority's own commands take the same path as relayed ones.

Research rolls are judged by the GM: `foundry/research-authority.js` reads the chat message (through
`integrations/dnd5e.js`) and the world, and the pure `core/research-judge.js` decides — the message's author, the
character's owner, the skill, freshness and single use, then the DC; the player never reports a result. The DC and
skills of a creature in several collections resolve like reveal thresholds (`docs/adr/0002`).

## Window look

The windows use an Obsidian (dark) and Warm Parchment (light) design system without external layout dependencies.
Tokens live on `.bestiary-app` in `styles/tokens.css`: «Ночь» (`night`) is the default palette,
`data-theme="parchment"` overrides colours when Foundry is in light mode, and `foundry/theme-root.js` stamps
`data-theme`, `data-tooltip-class`, and `data-motion` on render and restamps open windows when Foundry's scheme
or OS reduced-motion preference changes. The OS «reduce motion» caps the level at «off», Foundry's
`performance-low` at «reduced». `tests/ui/theme-contrast.test.js` keeps text and semantic colours at 4.5:1 on every
surface in both themes. Type uses bundled **Onest**, **Unbounded**, and **JetBrains Mono** (OFL, `assets/fonts`)
with `tabular-nums` for numbers.

Stylesheets, in the order `module.json` loads them: `tokens.css` (type, palettes) and `frame.css` (window wrapper,
resets, scrollbars, chat cards, the context menu). All Svelte 5 views inject their own scoped component styles via Vite
(`build/bestiary-journal.js`).

## Localisation

`lang/en.json` and `lang/ru.json`. `ru` also carries `BESTIARY.Data.*` overrides of dnd5e labels;
`localizeDndLabel` falls back to `CONFIG.DND5E` when a key is absent, so `en` does not need them.

## Checks

`npm run check` runs ESLint, `tools/check-project.mjs` (syntax, JSON, manifest paths, imports, localisation keys,
unique application ids) and the `node --test` suite. The release check in a running Foundry is in
`docs/live-check.md`, with `tools/live-check.js` for fonts, clipping, overflow and unlabelled buttons.
