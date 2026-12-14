# Changelog

## 0.9.0

### Changed

- **Foundry VTT 14.371 & D&D 5e 6.1.2 Baseline**: Updated module compatibility to Foundry VTT `14.371` (maximum `14`) and `dnd5e` `6.1.2`, and verified compatibility with current ecosystem modules (`tidy5e-sheet 15.2.0`, `midi-qol 14.7.3`, `dae 14.6.12`).
- **Tile Editor Migrated to Svelte 5**: Rebuilt `BestiaryTileEditor` (`src/ui/editors/TileEditorView.svelte`) on Svelte 5 with Obsidian and Warm Parchment styling and cover-derived ambient glow, replacing the last Handlebars template in the module.
- **Default Keybinding Changed to `B`**: Rebound `openBestiary` from `Shift + B` to `B` and updated keybinding hints and documentation accordingly.
- **Rendering, Cache & Sorting Performance**: Added `extractCreatureSummary()` and `getCreatureSummaries()` for collection grids, rosters, and notices; skipped `creature-cache` invalidation on non-NPC actors; added a structural `WeakMap` index to `getEntryContexts()`; shared a cached `Intl.Collator` helper (`compareText()`) across scripts and Svelte views; eliminated duplicate row/tier computation across `BestiaryApp`, `prepareCollectionContext()`, `buildCreatureRows()`, and `buildStatblock()`; batched `refreshBestiaryChatLinks()` snapshots; and deduplicated concurrent cover glow image decodes in `ambient-color.js`.
- **Layer & Module Structure Cleanup**: Extracted `scripts/core/bestiary-schema.js` from `bestiary-domain.js` to break the `core` import cycle, moved `chat-links.js` into `scripts/ui/`, organized higher-level world hooks into `scripts/foundry/world/`, editors into `scripts/ui/editors/`, UI primitives into `scripts/ui/shared/`, and grouped unit tests into matching layer folders (`deslop-please` clean with zero cycles or wide directories).

### Fixed

- **Research Skill Checks on dnd5e 6.1.2**: Updated `readResearchRoll()` to read `CheckMessageData` (`type === "check"` and `system.skill`) instead of the removed `flags.dnd5e.roll` flag.
- **Movement Speeds, Item Properties, Activities & Uses**: Updated `extractMovement()` to read `movement.speeds`, fixed `collectWeaponProperties()` and `collectEquipmentProperties()` to iterate `Set` properties (`system.properties` and `system.rarities`), updated `extractItemActivities()` and `formatTarget()` for `activation.value`, `activity.labels`, and `TargetField` (`template`/`affects`), read `uses.max` directly so remaining `uses.value` is never treated as max, and aligned `_weightUnitLabel()` with `dnd5e` weight unit keys (`lb`, `kg`, `tn`).
- **Sharing Rest Hook & Sheet Header Action**: Added `dnd5e.restCompleted` listener in `registerSharingClock()`, and set an explicit `action: "bestiaryMenu"` ID on `getHeaderControlsActorSheetV2` so Foundry v14 and Tidy5e header buttons render cleanly.

### Removed

- **Handlebars Template Stack & Pre-0.2 Migrations**: Removed `templates/tile-editor.hbs`, `styles/editors.css`, `HandlebarsApplicationMixin` boilerplate, pre-0.2 `0.1.x` schema migrations (`dataVersion`, `migrationBackup`, `creatureDetailLevels`, `creatureCustomDisplay`, `gmOnlyDetailToggle`), `journal-directory.js` jQuery/v12 fallbacks, and obsolete `dnd5e` pre-4.0 / `section.img` / `pack.metadata.package` fallbacks.

### Validation

- 199 automated unit tests pass, together with Vite production build, ESLint (`0` errors/warnings), project/manifest/locale validation (`60` scripts, `17` UI sources, `2` locales), and `deslop-please --lang typescript`.

## 0.8.4

### Fixed

- **Actor & Token Resolution for Bestiary Creatures**: Resolved unlinked scene tokens (`baseActor` / `actorId`) and world actor copies of compendium creatures (`_stats.compendiumSource` / `flags.core.sourceId`, including sibling world copies) to their canonical Bestiary entry across Token HUD chat sharing, actor context menus, chat card hydration/links, encounter reveal, and `game.bestiaryJournal` API helpers. The Token HUD button now appears only for NPCs tracked in the Bestiary, preventing broken unopenable chat cards for untracked actors.
- **Keybind `bringToFront()` Crash on First Open**: Awaited `this.mainApp.render({ force: true })` in `api.open()` and guarded `bringToFront()` calls against `element === null` across `BestiaryApp`, `BestiaryKnowledgeBoard`, and `api.js`, fixing `TypeError: Cannot read properties of null (reading 'style')` when opening the Bestiary via keybinding (`toggle()`).

### Validation

- 198 automated unit tests pass, together with Vite production build, ESLint (`0` errors/warnings), project/manifest/locale validation, and release archive packaging.

## 0.8.3

### Changed

- **Bundle & Codebase Cleanup**: Removed leftover Handlebars DOM fallback branches, unused actions, and dead context builders across the ApplicationV2 shells after the Svelte 5 migration, reducing the production bundle from `738.09 kB` to `673.25 kB`.
- **Documentation Sync**: Removed the discontinued `openGuide()` entry from [API.md](API.md) and updated [docs/architecture.md](docs/architecture.md) to reflect the `src/` Svelte 5 layout and current stylesheets.

### Removed

- **Unused Legacy Assets & Keys**: Removed the unused `scripts/ui/artwork.js` `.bestiary-art` binder, obsolete `libraryViewMode` and `collapsedFamilies` settings, unused theme/accent CSS variables in `styles/tokens.css`, and 80 unused localization keys from `lang/en.json` and `lang/ru.json`.

### Validation

- 193 automated unit tests pass, together with Vite production build, ESLint (`0` errors/warnings), project/manifest/locale validation, and release archive packaging.

## 0.8.2

### Fixed

- **Unknown Creature Sorting in Collections**: Fixed collection creature lists sorting masked `"Unknown creature"` entries alphabetically by the localized placeholder (placing known creatures starting with `V–Z`, such as `Wolf`, after unknown entries), and fixed `CR 0` creatures mixing with unknown-CR entries during CR sorting. Unknown names and unknown CRs now sort after known entries across all collection sort modes (`name-asc`, `name-desc`, `cr-asc`, `cr-desc`, and `progress-desc`), resolving [#11](https://github.com/TacticalOtaku/BestiaryJournal/issues/11).
- **Consistent Knowledge Tracker Alignment on Creature Cards**: Anchored the `.bj-creature-tier` badge to the bottom of `.bj-creature-body` so the progress indicator stays aligned across every card in a row regardless of name length, while removing line clamping on `.bj-creature-name` so long creature names wrap without truncation.

### Validation

- 211 automated unit tests pass, together with Vite production build, ESLint (`0` errors/warnings), project/manifest/locale validation, and release archive packaging.

## 0.8.1

### Changed

- **Share Creature Dialog**: Rebuilt the player knowledge sharing dialog on Svelte 5 (`BestiaryShareDialog` / `ShareDialogView.svelte`) in the v0.8.0 Obsidian and Warm Parchment design, featuring bounded `34×34` player avatars, current tier badges, `Select all` / `Clear all` controls, neutral scrollbars, and an upward-opening `SortSelect` tier picker.

### Fixed

- **Unstyled Share Dialog & Oversized Avatar**: Fixed the legacy `DialogV2` share prompt rendering unstyled with full-size SVG user avatars after the v0.8.0 stylesheet cleanup.

### Validation

- 210 automated unit tests pass, together with Vite production build, ESLint (`0` errors/warnings), project/manifest/locale validation, and release archive packaging.

## 0.8.0

Модуль развивается уже долгое время, и я чувствовал, что он оброс слишком большим количеством меню, подменю, слоев, дублирующего функционала и кнопок, которые усложняют его использование. В релизе 7.0 я попытался решить эту проблему, но тогда подход был не настолько глубоким, и я лишь уменьшил визуальный шум, как мне кажется. Поэтому это заняло некоторое время, и я собрал новый релиз, довольно крупный. Здесь есть немного нового минорного функционала, но в основном он был направлен на обновление UI, UX и в целом пользовательского опыта с точки зрения удобства работы с модулем: нет повторяющихся меню, нет каких-то меню, которые не должны быть доступны игрокам, например. Поэтому я надеюсь, что это станет удобнее. Ну и плюс я провел некоторую работу по оптимизации. Составляйте Issue по специальным шаблонам если есть запрос на новый функционал или баги текущего.

### Added

- **Svelte 5 + GSAP Interface Architecture**: Rebuilt all core windows — Collections Home, Collection Detail, Creature Sheet, Bulk Import, Party Knowledge Board, Bulk Research Config, Entry Settings, and Research Tiers — on Svelte 5, Vite 8, and GSAP 3 with smooth in-window view transitions, cover-adapted ambient header glow, custom dropdown selects, and `/` keyboard search shortcuts across keyboard layouts.
- **Drag-and-Drop Collection Reordering**: GMs can now drag and drop collections directly on the home screen to arrange their display order.
- **Fullscreen Artwork Lightbox**: Clicking a revealed creature portrait on the Creature Sheet opens a fullscreen lightbox preview.
- **Per-Viewer Dynamic Chat Cards**: Creature cards posted to chat are now rendered individually for each connected user based on their own knowledge tier (hiding spoilers in both card content and message speaker metadata, and updating live when knowledge changes).

### Changed

- **Streamlined Obsidian & Warm Parchment Design**: Unified all windows and chat cards under a clean Obsidian (dark) and Warm Parchment (light) visual language that automatically follows Foundry VTT's interface color scheme, removing redundant chrome, nested menus, and player-irrelevant controls.
- **Collection-First Navigation & Artbook Creature Sheet**: Replaced the multi-pane sidebar workspace with a two-level collection-first flow (Collections Home → Collection Detail) and a two-column artbook Creature Sheet with a single clean tier badge and tabbed dossier rail.
- **One-Click Token HUD Chat Action**: Simplified the Token HUD button to immediately send the creature's bestiary card to chat instead of opening a nested submenu (the **Bestiary…** menu remains in the Actor Directory and NPC sheet `⋮` menu).
- **Unified Editor Windows**: Reworked Bulk Import, Party Knowledge, Bulk Research Config, Entry Settings (with accurate `4:3` tile framing preview and instant fit toggles), and Research Tiers into a consistent layout with neutral scrollbars and clearer actions.

### Fixed

- **Uniform Unknown Creature Silhouettes**: Ensured unstudied creature placeholders (`mystery-man.svg`) ignore GM framing overrides (`cover`/focal point) and render at a consistent size across all creature cards.
- **Entry Settings Preview & Framing Parity**: Normalized default `"auto"` image fit to `"contain"` and matched the Entry Settings preview stage (`4:3`) to actual collection tile rendering.
- **Bulk Import Search & Shortcuts**: Fixed duplicate clear buttons inside the search input and made the `/` search shortcut work reliably in both English and Russian keyboard layouts.
- **Phantom Header Artifacts & Scrollbar Styling**: Removed stray badge numbers above editor window titles and replaced default Foundry red scrollbars with subtle theme-matched scrollbars across all bestiary windows.

### Removed

- **Legacy Handlebars Templates & Guide Window**: Removed the standalone **Guide & Features** window, onboarding hints setting, `BestiarySectionView` wrapper, and 8 obsolete `.hbs` templates, along with dead `HandlebarsApplicationMixin` boilerplate and unused localization keys.
- **Redundant Appearance & Action Controls**: Removed the manual Look drawer (theme/accent/density/cover-size overrides) in favor of Foundry's native theme scheme, and removed duplicate "View creature" context menu items where clicking the card already opens it.

### Validation

- 210 automated unit tests pass, together with Vite production build, ESLint (`0` errors/warnings), project/manifest/locale validation, and release archive packaging.

## 0.7.2

### Changed

- **Recently added**: Players only see creatures they know something about in the **Recently added** shelf on the overview and in the **Recent** view, so "Unknown creature" cards no longer reveal that the GM added new creatures. The GM still sees all of them.
- **Cover sheen**: Removed the light sheen that swept across covers and creature art on hover.

### Fixed

- **Collection cover hover**: Removed the hover zoom on collection and family covers. The hover image used `cover` while the frozen poster used `contain`, so covers jumped to a zoomed crop, and hidden collections showed both layers at once. Hover now keeps the same framing, and the backdrop no longer shifts or scales.
- **Cover editor buttons**: In the collection and family editor, an uploaded cover no longer covers the **Choose image** and **Clear** buttons, so the cover can be changed or removed again.
- **Unknown creatures**: Removed the custom unknown-creature silhouette (`assets/unknown-creature.svg`), which was drawn in the corner under uploaded covers. Unknown creatures use Foundry's `mystery-man.svg` placeholder again, in cards, lists, the creature sheet and chat. A load-error fallback no longer swaps in the placeholder once cover art has been drawn, and the emptied source image under drawn artwork stays hidden, so hidden collections show no broken-image glyph.

### Validation

- 210 automated unit tests pass, together with ESLint, Prettier, project/manifest validation, and Night/Parchment contrast checks.

## 0.7.1

### Fixed

- **Compact Window Sidebar & Header (`<= 760px`)**: Reworked the narrow-window sidebar into compact horizontal strips (`primary nav`, horizontally scrollable `collection` chips, and a single-row flex GM footer), overriding `.library-create-button` `width: 100%` and fixing `.library-sidebar-footer` grid wrapping so collection entries are never crushed into a few pixels when resizing small. Expanded `.workspace-header-actions .toolbar-search` cleanly across the available width.
- **Foundry `ApplicationV2` Minimize & Restore Behavior**: Reinforced `.minimized` and `.minimizing` rules in `styles/frame.css` (`display: none` on `.window-content`, `height: auto`, seamless header border) over Foundry's `@layer application` defaults, relaxed expanded minimums to `min(440px, 100vw - 24px) × min(340px, 100dvh - 24px)` (`360 × 260` for utility dialogs), and capped all non-minimized windows to the viewport (`100vw - 16px` × `100dvh - 16px`) for 720p/768p laptops.
- **Restoring Minimized Windows & Creature Rail Tab Switching**: Updated `createApi()` (`open`, `toggle`, `openCreature`), `BestiaryApp.openCollection`, `BestiaryGuideApp.open`, and `BestiaryKnowledgeBoard.open` so re-opening or toggling an already minimized window calls `maximize()` instead of staying collapsed or closing immediately; `openCreature(uuid, { rail })` now also switches tabs on already-open creature sheets.
- **Narrow Collection, Creature Sheet & Dialog Layouts**: Full-width search toolbar row below `680px` in collections, `2×2` `.creature-vitals-strip` grid below `560px`, tighter narrow sheet padding (`<= 620px`), single-column bulk research skills (`<= 520px`), and simplified bulk-import rows below `520px`.

### Validation

- 210 automated unit tests pass, together with ESLint, Prettier, project/manifest validation, and Night/Parchment contrast checks.

## 0.7.0

### Added

- **Smart Collection Preview Inspector**: Upgraded the collection quick-preview drawer with an inline family assignment selector, one-click whole-party tier assignment chips for GMs, a unified action tool strip, and clear empty-result reset states for filtered collections and Notes searches.
- **Horizontal Recent Shelf**: Added a dedicated horizontal scrollable recent-creatures shelf on the Library Overview without crowding collection cards.

### Changed

- **Unified Editorial Codex Design**: Unified button hierarchy (`.btn-primary-soft`, `.btn-ghost-sm`, uniform `34px` `.icon-btn` tools, `.toolbar-search`, `.window-kicker`, `.inline-tip`) across all 8 module windows, removed gradient glow buttons and heavy section borders in favor of cleaner editorial typography and rule dividers, and converted the creature sheet rail (`Knowledge`, `Notes`, `Tiers`) into a docked sticky inspector with a single-row player roster and top preview accent.
- **Accessible Card Anatomy**: Separated card activation (`<button class="*-hit">`) from secondary quick actions across collections, creatures, and family showcase tiles, and replaced full-badge card noise with calmer `.tier-indicator` accents while keeping `.tier-chip` badges in lists and inspectors.

### Fixed

- **Window Container Responsiveness (`@container bestiary-window`)**: Migrated all responsive breakpoints across the library, collection workspace, creature sheet, knowledge board, and editor dialogs from viewport `@media (max-width)` queries to Foundry window container queries so non-fullscreen windows adapt cleanly at any monitor resolution, and added `container: bestiary-sheet / size` on `.creature-detail-wrapper` so the docked rail stays strictly bounded to the window height.
- **Search & Batch Selection Edge Cases**: Fixed library CSS hiding `.library-creature-results` and `.library-notes-feed` during searches outside Overview, fixed case-insensitive search filtering in `BestiaryApp`, `BestiaryKnowledgeBoard`, and family showcase tiles (without hiding the create-family card), excluded hidden filtered rows from `BestiaryKnowledgeBoard` batch `Apply to selected`, restored CR display in library list view, and aligned `BestiaryTileEditor` preview framing (`aspect-ratio: 4 / 3`, `contain`) with card renders.
- **Focus, Sheen & Theme Polish**: Removed double focus rings inside `.toolbar-search`, fixed `.bestiary-frame` hover sheen conflicts with `.bestiary-art`, kept neutral `.rail-inline-button` hover styling unless `.is-danger` is explicitly set, extended `@media (forced-colors: active)` coverage, and tightened narrow sidebar (`<= 760px`) wrapping.

### Validation

- 208 automated unit tests pass, together with ESLint, Prettier, project/manifest validation, localization parity checks, and Night/Parchment contrast checks.

## 0.6.0

### Added

- **Party Knowledge Enhancements**: Added a whole-party quick-set column per creature row to assign one creature's tier to all players in one click, checkbox row multi-select (`Apply to selected` / `Apply to all`), live name search, and family scoping inside `BestiaryKnowledgeBoard`.
- **Visual Family Banners & Showcase**: Added a dedicated **Families** showcase grid view inside collections with cover art cards and direct actor/folder drag-and-drop targets, plus enlarged family header banners showing cover artwork, progress bars, and always-visible GM tools.
- **Custom Unknown Silhouette Artwork**: Added a custom archival vector silhouette (`assets/unknown-creature.svg`) framed for both **Night** and **Parchment** themes and chat cards when a creature's portrait is unknown.

### Changed

- **Unified Workspace & Cleaner Chrome**: Integrated collection browsing directly inside `BestiaryApp` via a shared `CollectionWorkspaceController` (`scripts/ui/collection-workspace.js`) so the collections sidebar, Look drawer, and Guide stay accessible across views (keeping `BestiarySectionView` compatible as a thin wrapper). Moved header utilities into normal flex flow, replaced unlabeled sidebar tool icons with a **Manage** menu, and unified creature cards across the library and collections.
- **Editorial Statblock Layout**: Replaced separate vital boxes and trait card grids with a hairline-divided vitals bar, always-visible ability modifiers/scores/saving throws (removing hover-only reveals), and a clean tabular traits and defenses ledger.

### Fixed

- Fixed minimized bestiary windows leaving an oversized blank frame by excluding `.minimized` and `.minimizing` states from minimum window size rules.
- Fixed sidebar navigation labels colliding on shorter/non-fullscreen windows by locking non-list sidebar chrome and giving the sidebar and collections list independent scrolling.

### Validation

- 205 automated unit tests pass, together with ESLint, Prettier, project/manifest validation, and Night/Parchment contrast checks.

## 0.5.1

### Changed

- **Unified Onest Typography**: Switched display headings across Bestiary windows and chat cards to the bundled **Onest** variable font (`Latin` + `Cyrillic`), replacing `Palatino` for Latin headings, and enabled `tabular-nums` on chat cards.
- **AIM Palette & Depth Alignment**: Updated **Night** and **Parchment** surface, text, status, tier, and accent tokens (lifting **Parchment** cards `#f8f4ea` over the `#efe8d8` canvas), added 3-tier depth shadows and `--suite-scrim`, and synced chat card palettes.
- **Documentation & Packaging**: Unified bilingual README layouts with manifest installation near the top, added AI disclosure sections, aligned architecture docs, and included `README.ru.md` in release archives.

### Fixed & Polished

- **Compositor-Only Motion & Accessibility**: Replaced `height`, `grid-template-columns`, and `box-shadow` transitions with `transform`/`opacity` animations (`animateDisclosure` and collection preview), suppressed `.ability-score` hover lift under `Reduced`/`Off` motion, added `280ms` `.aim-theme-fade` transitions on live theme switches, added `@media (forced-colors: active)` rules, tinted selected collection grid cards with `--suite-accent-soft`, and narrowed custom WebKit scrollbars to `6px`.

### Validation

- 201 automated unit tests pass, together with ESLint, Prettier, project/manifest validation, and Night/Parchment contrast checks.

## 0.5.0

### Added

- **Custom Research Tiers**: Worlds are no longer limited to the 4 default tiers (`Unknown`, `Rumors`, `Studied`, `Mastered`). GMs can now add up to **10 total tiers**, insert new tiers anywhere in the ladder (between existing tiers or above `Mastered`), edit names and player hints, choose from curated FontAwesome icons and 10 contrast-checked theme colors, reorder tiers with arrow controls, or delete tiers — with automatic remapping of all existing player knowledge, creature thresholds, and global block defaults.
- **Configurable Encounter Reveal Target**: Added the **Encounter reveal tier** (`encounterRevealTier`) setting (also editable directly inside **Research tiers**) so GMs can pick any custom or built-in tier granted when **Meeting in combat** triggers.
- **Interactive Onboarding Guide & Contextual Hints**:
  - Added the role-aware **Guide & Features** window (`BestiaryGuideApp`, opened automatically once per user on first Bestiary launch and anytime via `?`, the sidebar button, Module Settings, or `game.bestiaryJournal.openGuide()`), showing tailored Quick Start steps for GMs and players, a live preview of the world's configured tier ladder, note privacy rules, and keyboard/drag shortcuts.
  - Added a dismissible rotating **Quick Tip** banner on the Library Overview, an inline hint under **Notes** showing active channel privacy (`Private`, `Party`, `GM`), contextual hints in empty states/preview/research panels, richer tool tooltips, and the per-user **Show guide & contextual hints** (`showOnboardingHints`) toggle.

### Fixed & Changed

- **Unified Tier Ladder Styling**: In **GM view**, all steps in `.tier-ladder` now unlock equally without highlighting the highest tier as `isCurrent`, and active player steps highlight via primary theme text ink (`--suite-text`), bold weight, and a tier-colored icon instead of coloring the label text.
- **Safe Legacy Upgrade & Snapshot Portability**: Moved internal `"GM only"` constant `NEVER_TIER` from `4` to `100` (`tierSchemaVersion` migrates legacy `4` values automatically once per world), and bumped snapshot export format to `2` while keeping format `1` imports compatible.

### Validation

- 199 automated unit tests pass, together with ESLint, project/manifest validation, and Night/Parchment contrast checks.

## 0.4.7

### Added

- **Mid-combat encounter reveal & disposition filter**: Added world setting **Reveal hidden enemies mid-combat** (`encounterRevealOnUnhide`, enabled by default) reacting to `updateCombatant` and `updateToken` when hidden enemies are revealed or flip disposition during an active fight, and excluded friendly NPC tokens (`CONST.TOKEN_DISPOSITIONS.FRIENDLY`) from **Encounter reveal**.

### Changed

- **Server-scoped note storage (`JournalEntry` / `JournalEntryPage`)**: Moved creature notes off the monolithic `bestiarySocial` world setting into hidden, permission-scoped `JournalEntry` documents (`foundry/note-store.js`) — GM-only (`default: NONE`), per-author private (`default: NONE`, `[authorId]: OBSERVER`), and party-shared (`default: OBSERVER`) — so private and unshared GM notes are isolated on the server, single-note edits update only one `JournalEntryPage`, and non-shared note updates no longer emit `refreshBestiary` over the module socket. Existing `bestiarySocial` notes migrate automatically on GM startup (`foundry/migrations.js`).
- **Modularized entry point**: Extracted settings/keybindings (`foundry/settings.js`), chat creature links (`foundry/chat-links.js`), and Journals sidebar integration (`foundry/journal-directory.js`) out of `scripts/main.js`, preserving the `ui → foundry → integrations → core` dependency hierarchy.

### Validation

- 186 automated unit tests pass, together with ESLint and project/manifest validation.

## 0.4.6

### Fixed

- **Encounter Reveal privacy**: Hidden combatants and hidden tokens (`combatant.hidden` or `combatant.token?.hidden`) no longer grant players Rumors when combat starts (`collectVisibleEncounterUuids`, covered by unit tests in `tests/encounter.test.js`).

### Changed

- **License & Docs**: Adopted **GNU GPL v3.0** (`GPL-3.0-only`), translated `README.md` into English while keeping `README.ru.md`, and added UI screenshots under `docs/screenshots/`.
- **Manifest & Release Pipeline**: Switched `manifest` to `releases/latest/download/module.json`, added `readme`, `changelog`, `bugs`, `license`, and `media` metadata, added issue forms (`CONTRIBUTING.md`, `.github/ISSUE_TEMPLATE/`), and added `.github/workflows/release.yml`.

## 0.4.5

### Fixed

- Prevented duplicate `change` event listeners when re-rendering `BestiaryEntryEditor` by moving outer form listener binding into `_onFirstRender`.
- Enabled Foundry `PARTS.*.scrollable` scroll restoration across `BestiaryApp`, `BestiarySectionView`, `BestiaryCreatureView` (using the root empty-string selector `""` together with `.rail-body`), and `BestiaryKnowledgeBoard`, fixing scroll resets on creature card re-renders.
- Scoped legacy `::-webkit-scrollbar` rules under `@supports not (scrollbar-color: auto)` so standard `scrollbar-color` and `scrollbar-width` take effect without dead fallback rules.
- Updated `DialogV2.confirm` and `DialogV2.wait` prompts to open as true modal top-layer dialogs (`modal: true`) via a shared `confirmDialog` helper, and aligned `showContextMenu` / callers with Foundry v14 `{ label, visible, onClick }` menu entries.
- Replaced mutating array `.sort()` calls in `sortByKnownName` and `[...arr].sort()` copies with non-mutating `.toSorted()`.

### Accessibility and UI Polish

- Connected editor `<label>` elements via unique window field `id`s, converted the skill checkbox group to `<fieldset>` / `<legend>`, wrapped search controls in `<search>` landmarks with screen-reader labels, and added `aria-label` to unlabeled icon buttons and `<select>` controls.
- Separated `.creature-item-toggle` into its own `<button type="button" aria-expanded>` outside `<label class="item-tier-control">`, kept `aria-expanded` synced on section and family accordions, added `aria-pressed` sync to segmented controls, and upgraded `.rail-tabs` / `.comment-channel-tabs` to ARIA `tablist` / `tab` widgets with arrow-key navigation.
- Upgraded `showContextMenu` to `<div role="menu">` with `popover="manual"`, `<button role="menuitem">` items, `ArrowUp`/`ArrowDown`/`Home`/`End` navigation, and focus restoration on `Escape` / `Tab`.
- Added explicit `color-scheme` (`dark` / `light`) per theme, live `prefers-reduced-motion` `change` listener tracking, `:focus-within` / forced-colors focus outlines on wrapped controls, `scrollbar-gutter: stable`, `text-wrap` refinements, and cached `Intl.DateTimeFormat` formatting.

### Validation and compatibility

- 175 automated tests pass, together with ESLint, Prettier, manifest validation, and live Foundry VTT `14.367` QA verification.

## 0.4.4

### Added

- Per-device **Collection covers** (`uiCoverSize`) selector inside the library's Look drawer with **Small**, **Medium** (default), and **Large** options, so each user can fit up to 5 covers per row or keep larger cards depending on their display size.
- Container-responsive typography and spacing for narrow collection cards so titles, metadata, progress bars, and action buttons stay legible at dense grid widths.

### Changed

- Switched collection cover frames to a universal `1 / 1` aspect ratio with `object-fit: contain` over the blurred backdrop, keeping vertical book covers and wide illustrations uncropped without excessive horizontal padding.
- Updated compact density (`uiDensity`) to tighten grid spacing cleanly instead of forcing a `270px` minimum collection card width.

### Validation and compatibility

- 168 automated tests pass, together with ESLint, Prettier, and manifest validation (`Foundry VTT 14.367` and `dnd5e 5.3.3`).

## 0.4.3

### Added

- World setting **Include custom skills** (`includeCustomSkills`, GM-only, off by default): dynamically discovers all non-standard skills registered in `CONFIG.DND5E.skills` (for modules such as SystemCustomizer) and adds them to entry editors, bulk research configuration, creature research panels, and GM roll verification.
- Long custom skill names wrap cleanly inside entry editor and bulk research skill grids.

### Fixed and Changed

- Disabling **Include custom skills** excludes custom skills from editors, bulk updates, and GM roll judgement (falling back to the automatic type skill if no standard skills remain) while keeping saved custom skill picks intact in creature data.
- Excluded `.DS_Store` from `.gitignore`, release zip builds (`tools/package.mjs`), and local Foundry deploys (`tools/deploy.mjs`).
- Added `DensityHint` for `uiDensity` symmetry, removed unused `BESTIARY.Creatures`, included `tools/live-check.js` in `npm run validate`, aligned `docs/architecture.md` CSS/layer documentation, cleaned `.prettierignore`, and formatted the repository with Prettier.

### Validation and compatibility

- 167 automated tests pass, together with ESLint, Prettier, and project/manifest validation.
- Compatible with Foundry VTT 14.367 (v14) and dnd5e 5.3.3+. Custom skill discovery is verified in unit tests via mocked `CONFIG.DND5E.skills`.

## 0.4.2

### Artwork and usability

- Larger collection tiles show the complete cover over a softly blurred background, with captions below the artwork.
- Collection covers and creature portraits remain still until hover or keyboard focus. Animated artwork respects motion settings; static artwork receives a subtle light effect.
- Finite GIF animations restart on repeated interaction for locally hosted artwork. External images retain native playback when CORS prevents independent playback sources.
- Collection and family controls are visible on keyboard focus; item disclosures update their accessibility state.

### Fixes

- Research chat outcomes disclose names and automatic DCs only when all recipients know them, and preserve blind-roll visibility.
- Concurrent requests cannot consume the same research roll twice.
- Legacy migrations save recovery data before writing and restore originals after failed writes, retaining the backup if rollback fails.
- Rapid comment submissions no longer create duplicates; pending saves preserve newly typed drafts and allow retry after failure.
- Creature cards distinguish entry locks from inherited collection locks.
- A newly selected collection cover can be cleared immediately without reopening the editor.

### Validation and compatibility

- 157 automated tests pass, together with lint and manifest validation.
- Artwork tested in Foundry VTT 14.367: multiple aspect ratios, repeated GIF playback, themes, density, narrow windows and GM player preview.
- Requires Foundry VTT 14.367 (v14) and dnd5e 5.3.3 or later within the declared compatibility range. No public API changes.

## 0.4.1

### Changed

- A creature in several collections shows players the same thing everywhere: each block and action opens at the lowest tier any of their collections sets. The GM's tier editor names the collection that opens a block earlier.
- A card posted «for the party» in a world without players shows only the silhouette.
- «Preview as» a player shows that player's collections and research panel (the roll stays theirs) instead of the GM's.
- A refused action says why: a note in the GM channel, someone else's note, a creature the player cannot open. These used to do nothing without a word.
- A creature in several collections has one research check: the lowest DC and every allowed skill among the collections the player sees. The collection a roll comes from no longer changes its DC.

### Fixed

- The GM's library lists creatures whose actor was deleted, marked like in collections, so its count matches the collection covers.
- A content block no tier reveals is marked «GM only» on the GM's card again.
- The research result in chat names the skill in the module's own translation, as the card does.

### Development

- What a viewer knows of a creature is one module, the knowledge lens (`core/knowledge-lens.js`); every page asks it. Reveal thresholds and the research check of a creature in several collections resolve to the most lenient one the player can see (`docs/adr/0001`, `docs/adr/0002`).
- The library and collection rows come from one module (`ui/creature-rows.js`), and the creature card passes on only the fields of blocks the viewer knows (a whitelist in `ui/creature-statblock.js`).
- The reducer decides who may run a command; the store is transport only. A research roll is judged by a pure function (`core/research-judge.js`), and dnd5e is read only through `integrations/dnd5e.js`.
- Snapshot import has its own module (`core/snapshot-import.js`); the plan the GM confirms is the import run on a copy.
- `GLOSSARY.md` and `docs/adr/` record the domain terms and the decisions behind them.

## 0.4.0

### Added

- A new look based on the AIM design system: **Night** and **Parchment** themes, six accents, the Onest interface font (bundled, with Cyrillic) and Palatino for Latin headings. Big collection covers, creature cards built from AIM's tiles and cards, tier tags with a tier ladder, and one form style across the editors.
- **Window look** drawer in the library: theme (Auto, Night, Parchment, or Like AIM), accent, density (comfortable or compact) and motion (full, reduced, off), chosen per user. The OS reduced-motion setting turns motion off; Foundry's low performance mode reduces it.
- **Party knowledge** board for the GM: creatures down, players across, a tier in each cell, and one tier for a whole selection after a confirmation. Locked creatures are skipped.
- **Bestiary…** in the actor directory's context menu, an NPC sheet's ⋮ menu and the token HUD: open the creature, add it to a collection, give the party a tier.
- **Encounter reveal** world setting: when a creature from the bestiary fights the party, players who do not know it get Rumours.
- Collection covers show progress: the player's own, or for the GM what the whole party knows.
- A «new» marker on creatures a player learned more about since they last looked, and a notification when their tier rises.
- **Party notes** in the library: every note about the creatures a player can open, newest first.
- An «Unidentified» group: a player sees a creature they cannot name there, not in its family, which would hint at what it is.
- A public API for macros and other modules, `game.bestiaryJournal` (see `API.md`).
- Empty lists say what to do next: create a collection, open the collections, or clear the search.

### Changed

- The research panel shows the DC only once the player knows the CR or the GM set the DC, and the skill only once they know the type or the GM set it. Chat results follow the same rule.
- Chat cards carry the tier they were posted at and follow Foundry's chat theme.
- Plural forms in every count («1 существо», «4 существа»).
- Confirmations name their action («Remove creature», «Delete collection») instead of Yes and No.
- Windows do not shrink below 540 × 420; narrow collection windows turn their toolbar into icons.

### Fixed

- Per-action tier lists showed «Unknown» instead of «Same as block» when there was no override.
- Languages showed dnd5e keys instead of their names.
- Broken artwork shows the silhouette, and a deleted actor shows no CR, AC or HP.
- Open windows refresh after an actor in the bestiary is edited.
- A collection or family cannot be saved without a name, and an editor stays open when saving fails, so nothing typed is lost.
- Exporting one creature says so.
- A chat card of an actor with no artwork showed a broken image.
- The closed filter panel of a collection could take keyboard focus off screen.
- Headings, context menus and tooltips no longer fall back to Foundry's fonts.

### Development

- The collection window's search, filters and sort order are a pure module with tests (`core/collection-filter.js`); the collection view model and the creature statblock moved out of their windows.
- `docs/live-check.md` and `tools/live-check.js`: the release check in a running Foundry, with a script for fonts, clipping, overflow and unlabelled buttons.
- The stylesheet is split into tokens, frame, library, collection, creature, editors, board, density, motion and content, with a contrast test for both themes.

## 0.3.3

### Fixed

- A creature that sits in several collections is read through the same collection everywhere: the first one on display. Before, after collections were reordered, a library tile and the card it opens could follow different reveal settings.
- Removing a creature from a collection is blocked only by a lock in that collection, not by a lock on the same creature elsewhere.
- Bulk import with **Copy into world** creates all actors in one request (20 monsters in about half a second) and says so when the copy fails, instead of only writing to the console.

### Changed

- Sharing knowledge no longer keeps a separate share log in the world settings. Nothing displayed it, and it grew with every share; the knowledge record still notes who shared it.

### Development

- Tests for the creature card (nothing an unknown creature hides reaches the card) and for the pre-0.2 data migration (a failed write leaves the world untouched).
- The entry lookup no longer re-normalises the whole bestiary on every call.
- Removed unused exports.

## 0.3.2

### Fixed

- **To chat** from a player's creature card posts only what the whole party knows, so it no longer reveals a creature past the sharing rules.
- Actions read dnd5e 5.3 activities correctly: saving throws name their abilities instead of "[OBJECT SET]", attacks show their full to-hit and their kind, damage shows the resolved formula and damage types instead of "@mod".
- A description that fails to enrich is left empty instead of showing its raw text, GM secret blocks included.
- Bulk import no longer lists the previous compendium when the source is switched while it is still loading.
- Switching collections clears the type and size filters along with the family filter.
- Players no longer see or count entries of deleted actors in a collection; the GM still does, to clean them up.
- `npm run deploy` finds the Foundry Data folder on macOS without `FOUNDRY_DATA`.

### Development

- Tests for the GM command relay (replayed, forged and GM-only requests, research rolls) and for dnd5e activity parsing.
- Chat links read the bestiary once per refresh instead of once per link.
- Removed unused helpers; one shared `escapeHTML` (Foundry's), speed label and name sort.

## 0.3.1

### Added

- **When players may share** world setting: always, out of combat (default) or after a rest. A player whose character is in a started combat cannot share; in "after a rest" worlds the character must take a short or long rest after their last combat round. The authoritative GM records rests and fights and enforces the rule.
- **To chat (what players know)** in the creature menu of a collection: the GM posts a creature card without opening it, showing only what every player already knows.
- Perception is offered as a research skill.
- **Damage modification** block (tier 3 by default): flat amounts dnd5e adds to or removes from incoming damage, shown as "All damage −3" when one amount covers every type.

### Changed

- Defensive traits are split into damage and condition immunities. Damage chips carry their kind: full shield for immunity, half shield for resistance, arrows for damage modification, a cracked heart for vulnerability; protection is green, weakness red.
- The research settings window opens on the DC and skills already in force for the chosen scope, and says when the entries differ.

### Fixed

- After importing a bestiary, text fields such as a new family's name accepted typing again: the file picker now lives in the document like Foundry's own, so the desktop app gets its keyboard focus back.
- The import and share dialogs are wider and resizable, and their buttons wrap instead of overlapping.
- A creature card posted to chat keeps its 52 px portrait when the module is disabled.

## 0.3.0

### Added

- **Debug logging** client setting: detailed diagnostics in the browser console, off by default.

### Changed

- The window honours the operating system's reduce-motion preference for its CSS transitions and entrance animation too.
- The manifest caps compatibility at Foundry 14 until the next core generation is tested.

### Development

- Scripts are layered into `core/`, `foundry/`, `integrations/` and `ui/`; `scripts/main.js` is the entry point; `.mjs` files became `.js`; `languages/` became `lang/`. See `docs/architecture.md`.
- One logger (`scripts/core/logger.js`) replaces direct console calls with three different prefixes.
- ESLint and Prettier; `npm run check`, `deploy`, `package` and `release` as in the other TacticalOtaku modules; the archive goes to `dist/`.
- Font Awesome classes use the current `fa-solid` / `fa-regular` names.

## 0.2.5

### Changed

- **Favourites and collapsed families belong to the user, not the browser.** They are stored on the server and are the same on every device a player uses. Existing favourites move over automatically on first login; marks from several browsers are merged.

### Fixed

- Toggling "Allow sharing between players" and "Research by roll" updates open cards at once: the share and roll buttons appear or disappear without reopening the window.
- The version in `package.json` matches the module manifest.

### Development

- Tests for the preference move: merging, a retry after a failed write, a damaged local value.

## 0.2.4

### Security

- Knowledge tiers apply across the whole interface: the library, collection, quick view, filters, search and sorting no longer reveal a name, portrait, type, CR, AC or hit points beyond what the viewer knows. That data does not reach hidden page attributes either.
- The GM checks research rolls. The player makes a regular dnd5e check; the GM verifies the chat message (author, character owner, skill, freshness, single use), computes the DC and the result, and posts the outcome. A client can no longer report "success" or get around single-attempt mode.
- A player's request to the GM is cleared once handled and a replayed socket message is ignored, so someone else's command cannot be run again.
- "Send to chat" and the research result in chat show only what the sender knows: an unknown creature is sent as an unnamed silhouette.
- Sharing knowledge accepts only players of the world; notes and sharing work only for bestiary creatures available to the author.
- Hiding a collection or a creature takes effect at once in windows players already have open.

### Fixed

- The bestiary button appears again in the header of the Journal tab (Foundry v13+ hook).
- The biography falls back to the main text when the public version is empty.
- Bulk import from world actors: the list scrolls again, the Import button no longer slides off the window, and loading shows a progress indicator.
- "Copy to world" uses the regular compendium import and recognises actors already copied by their source, not by name.
- The entry editor no longer loses unsaved edits when the image source changes and no longer turns an automatic skill into an explicit one.
- The research panel and the roll take the DC from the same entry.
- Editing a note can be cancelled; switching the channel cancels editing.
- Activation time and item type labels no longer show raw localisation keys; a creature's special speed appears on the card.
- JSON import: "replace" keeps locked collections; "merge" matches collections by id first and repairs duplicate ids and creatures. Before applying, the dialog shows what will be merged, created and deleted.
- Exporting one collection archives knowledge about its creatures only.
- Every action reports an error (no GM, timeout, lock) instead of failing silently.

### Changed

- Navigation: Overview, All creatures (by name), Recent, Favourites. Search in the overview covers every creature.
- The layout follows the window's width, not the monitor's; in a narrow window the sidebar folds into an icon strip and the quick view slides over the list.
- Fixed in the interface: a filter badge showing "0", list rows shifting without a knowledge badge, spacing in the collection editor and dialogs, a sticky drag highlight, the strip of a closed preview panel, collapsed families going out of sync, the background of open filters, the window's dark theme.
- Search, the selected creature and panel scrolling survive updates from other players.
- Window titles update when the collection changes or a name is revealed.
- The context menu closes on Esc, scrolling and focus loss and works from the keyboard; action cards expand from the keyboard.
- Creature data is cached and recomputed only when the actor or its items change; actors load in parallel.
- Updates are batched and windows redraw only for changes that concern them. The double redraws after every action are gone.

### Development

- Removed deprecated calls: `enrichHTML({ async })`, positional `rollSkill`, the global `FilePicker` and `saveDataToFile`, `render(true)`.
- New modules: `research-authority`, `creature-cards`, `creature-cache`, `command-feedback`.
- Store tests with a Foundry stand-in: replayed and forged requests, roll checks.

### Known limitation

- Foundry world settings are readable by every client, so a player with the console can read other players' knowledge and notes. See the README.

## 0.2.3 and earlier

History before 0.2.4 was not kept in this file.
