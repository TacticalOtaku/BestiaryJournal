import {
  MAX_RESEARCH_TIER,
  MIN_RESEARCH_TIER,
  RESEARCH_SKILLS,
  clampKnownTier,
  clampTier,
  remapTierMap,
  remapTierValue,
} from "./research-model.js";
import { importSnapshot } from "./snapshot-import.js";

/**
 * Pure bestiary rules: normalization, selectors and the command reducer.
 *
 * The world state is split across three stores so a chat comment does not
 * rewrite the whole structure blob:
 *   data      – sections, families, creature entries, locks, tier overrides
 *   knowledge – what each user has researched
 *   social    – comments
 */

export const STORE_KEYS = Object.freeze(["data", "knowledge", "social"]);

export const BESTIARY_COMMANDS = Object.freeze({
  CREATE_SECTION: "createSection",
  UPDATE_SECTION: "updateSection",
  DELETE_SECTION: "deleteSection",
  TOGGLE_SECTION_VISIBILITY: "toggleSectionVisibility",
  SET_SECTION_LOCK: "setSectionLock",
  REORDER_SECTIONS: "reorderSections",

  CREATE_FAMILY: "createFamily",
  UPDATE_FAMILY: "updateFamily",
  DELETE_FAMILY: "deleteFamily",

  ADD_CREATURE: "addCreature",
  ADD_CREATURES: "addCreatures",
  REMOVE_CREATURE: "removeCreature",
  TOGGLE_CREATURE_VISIBILITY: "toggleCreatureVisibility",
  UPDATE_CREATURE_ENTRY: "updateCreatureEntry",
  BULK_UPDATE_RESEARCH: "bulkUpdateResearch",
  SET_CREATURE_LOCK: "setCreatureLock",
  MOVE_CREATURE: "moveCreature",
  IMPORT_SNAPSHOT: "importSnapshot",

  SET_KNOWLEDGE: "setKnowledge",
  RESET_KNOWLEDGE: "resetKnowledge",
  RECORD_RESEARCH: "recordResearch",
  SHARE_KNOWLEDGE: "shareKnowledge",
  REMAP_TIER_VALUES: "remapTierValues",

  ADD_COMMENT: "addComment",
  UPDATE_COMMENT: "updateComment",
  DELETE_COMMENT: "deleteComment",
  TOGGLE_COMMENT_PIN: "toggleCommentPin",
});

/** Commands a non-GM user may request from the authoritative GM. */
export const PLAYER_COMMANDS = Object.freeze(
  new Set([
    BESTIARY_COMMANDS.RECORD_RESEARCH,
    BESTIARY_COMMANDS.SHARE_KNOWLEDGE,
    BESTIARY_COMMANDS.ADD_COMMENT,
    BESTIARY_COMMANDS.UPDATE_COMMENT,
    BESTIARY_COMMANDS.DELETE_COMMENT,
  ]),
);

/** A command the authority refused, with a localisation key the requester shows in their own language. */
export class BestiaryCommandError extends Error {
  constructor(key, data = {}) {
    super(key);
    this.key = key;
    this.data = data;
  }
}

const COMMENT_CHANNELS = Object.freeze(["gm", "private", "party"]);
const IMAGE_SOURCES = Object.freeze(["portrait", "token"]);
const IMAGE_FITS = Object.freeze(["auto", "contain", "cover"]);

// ── Normalization ──────────────────────────────────────────────────────────

export function normalizeBestiaryData(value, maxTier = MAX_RESEARCH_TIER) {
  const source = isObject(value) ? value : {};
  const sections = Array.isArray(source.sections) ? source.sections : [];
  return {
    revision: safeInt(source.revision, 0),
    sections: sections.map((section, index) => normalizeSection(section, index, maxTier)),
  };
}

function normalizeSection(value, index = 0, maxTier = MAX_RESEARCH_TIER) {
  const source = isObject(value) ? value : {};
  const families = Array.isArray(source.families) ? source.families : [];
  const creatures = Array.isArray(source.creatures) ? source.creatures : [];
  return {
    id: String(source.id ?? ""),
    name: String(source.name ?? ""),
    image: String(source.image ?? ""),
    hidden: !!source.hidden,
    locked: !!source.locked,
    sort: safeInt(source.sort, index * 100),
    updatedAt: safeInt(source.updatedAt, 0),
    families: families.map((family, familyIndex) => normalizeFamily(family, familyIndex)),
    creatures: creatures.map((entry) => normalizeCreatureEntry(entry, maxTier)),
  };
}

function normalizeFamily(value, index = 0) {
  const source = isObject(value) ? value : {};
  return {
    id: String(source.id ?? ""),
    name: String(source.name ?? ""),
    image: String(source.image ?? ""),
    hidden: !!source.hidden,
    sort: safeInt(source.sort, index * 100),
    updatedAt: safeInt(source.updatedAt, 0),
  };
}

function normalizeCreatureEntry(value, maxTier = MAX_RESEARCH_TIER) {
  const source = isObject(value) ? value : {};
  const image = isObject(source.image) ? source.image : {};
  const research = isObject(source.research) ? source.research : {};
  return {
    uuid: String(source.uuid ?? ""),
    addedAt: safeInt(source.addedAt, 0),
    hidden: !!source.hidden,
    locked: !!source.locked,
    familyId: source.familyId ? String(source.familyId) : null,
    label: String(source.label ?? source.name ?? ""),
    thumb: String(source.thumb ?? ""),
    image: {
      source: IMAGE_SOURCES.includes(image.source) ? image.source : "portrait",
      fit: IMAGE_FITS.includes(image.fit) ? image.fit : "auto",
      focusX: clampPercent(image.focusX, 50),
      focusY: clampPercent(image.focusY, 50),
    },
    research: {
      dc:
        research.dc === null || research.dc === undefined || research.dc === ""
          ? null
          : safeInt(research.dc, 10),
      skills: Array.isArray(research.skills)
        ? research.skills.filter((skill) => typeof skill === "string" && skill)
        : [],
    },
    blockTiers: normalizeTierMap(source.blockTiers, maxTier),
    itemTiers: normalizeTierMap(source.itemTiers, maxTier),
  };
}

function normalizeTierMap(value, maxTier = MAX_RESEARCH_TIER) {
  if (!isObject(value)) return {};
  const result = {};
  for (const [key, raw] of Object.entries(value)) {
    if (typeof key !== "string" || !key) continue;
    result[key] = clampTier(raw, MIN_RESEARCH_TIER, maxTier);
  }
  return result;
}

export function normalizeKnowledge(value, maxTier = MAX_RESEARCH_TIER) {
  const source = isObject(value) ? value : {};
  const users = isObject(source.users) ? source.users : {};
  const normalized = {};
  for (const [userId, records] of Object.entries(users)) {
    if (!isObject(records)) continue;
    const bucket = {};
    for (const [uuid, record] of Object.entries(records)) {
      if (!isObject(record)) continue;
      bucket[uuid] = normalizeKnowledgeRecord(record, maxTier);
    }
    normalized[userId] = bucket;
  }
  return { revision: safeInt(source.revision, 0), users: normalized };
}

function normalizeKnowledgeRecord(value, maxTier = MAX_RESEARCH_TIER) {
  const source = isObject(value) ? value : {};
  return {
    tier: clampKnownTier(source.tier, MIN_RESEARCH_TIER, maxTier),
    source: String(source.source ?? "gm"),
    updatedAt: safeInt(source.updatedAt, 0),
    grantedBy: source.grantedBy ? String(source.grantedBy) : null,
    attempts: safeInt(source.attempts, 0),
    blocked: !!source.blocked,
    lastRoll: isObject(source.lastRoll)
      ? {
          total: safeInt(source.lastRoll.total, 0),
          dc: safeInt(source.lastRoll.dc, 0),
          success: !!source.lastRoll.success,
          skill: String(source.lastRoll.skill ?? ""),
          at: safeInt(source.lastRoll.at, 0),
        }
      : null,
  };
}

export function normalizeSocial(value) {
  const source = isObject(value) ? value : {};
  const comments = Array.isArray(source.comments) ? source.comments : [];
  return {
    revision: safeInt(source.revision, 0),
    comments: comments.filter(isObject).map(normalizeComment),
  };
}

function normalizeComment(value) {
  return {
    id: String(value.id ?? ""),
    uuid: String(value.uuid ?? ""),
    authorId: String(value.authorId ?? ""),
    channel: COMMENT_CHANNELS.includes(value.channel) ? value.channel : "private",
    shared: !!value.shared,
    pinned: !!value.pinned,
    text: String(value.text ?? ""),
    createdAt: safeInt(value.createdAt, 0),
    editedAt: value.editedAt ? safeInt(value.editedAt, 0) : null,
  };
}

export function createBestiaryState(sources = {}, maxTier = MAX_RESEARCH_TIER) {
  return {
    data: normalizeBestiaryData(sources.data, maxTier),
    knowledge: normalizeKnowledge(sources.knowledge, maxTier),
    social: normalizeSocial(sources.social),
  };
}

// ── Viewer helpers ─────────────────────────────────────────────────────────

/** A viewer is always `{ id, isGM }` (a Foundry user will do), so the note rules always know who is asking. */
function isGameMaster(viewer) {
  return !!viewer?.isGM;
}

function viewerId(viewer) {
  return String(viewer?.id ?? "");
}

export function isSectionVisible(section, viewer) {
  return isGameMaster(viewer) || !section?.hidden;
}

function isFamilyVisible(family, viewer) {
  return isGameMaster(viewer) || !family?.hidden;
}

export function isCreatureEntryVisible(entry, section, viewer) {
  if (isGameMaster(viewer)) return true;
  if (entry?.hidden) return false;
  if (!entry?.familyId) return true;
  const family = section?.families?.find((item) => item.id === entry.familyId);
  return !family?.hidden;
}

export function selectVisibleSections(data, viewer) {
  return normalizeBestiaryData(data)
    .sections.filter((section) => isSectionVisible(section, viewer))
    .sort((left, right) => left.sort - right.sort);
}

export function selectVisibleFamilies(section, viewer) {
  return (section?.families ?? [])
    .filter((family) => isFamilyVisible(family, viewer))
    .sort((left, right) => left.sort - right.sort);
}

export function selectVisibleCreatureEntries(section, viewer) {
  return (section?.creatures ?? []).filter((entry) => isCreatureEntryVisible(entry, section, viewer));
}

function findSection(data, sectionId) {
  return data?.sections?.find((section) => section.id === sectionId) ?? null;
}

function findFamily(section, familyId) {
  return section?.families?.find((family) => family.id === familyId) ?? null;
}

/**
 * All (section, entry) pairs holding this creature — it may live in several —
 * in display order, so every view picks the same first collection. `data` must
 * already be normalized.
 */
export function getEntryContexts(data, uuid) {
  const contexts = [];
  for (const section of (data?.sections ?? []).toSorted((left, right) => left.sort - right.sort)) {
    for (const entry of section.creatures) {
      if (entry.uuid === uuid) contexts.push({ section, entry });
    }
  }
  return contexts;
}

function parseTokenActorUuid(uuid) {
  if (typeof uuid !== "string") return null;
  const match = /^Scene\.[^.]+\.Token\.[^.]+\.Actor\.([^.]+)$/.exec(uuid);
  return match ? `Actor.${match[1]}` : null;
}

function compendiumSourceOf(doc) {
  return doc?._stats?.compendiumSource ?? doc?.flags?.core?.sourceId ?? null;
}

/**
 * Resolves a creature UUID or Actor-like document (including unlinked tokens
 * and world actors imported from a compendium) to the matching entry UUID in
 * the bestiary, preserving display-order priority across collections.
 */
export function resolveBestiaryUuid(data, target, { getActor = null } = {}) {
  if (!target) return null;
  const directUuid = typeof target === "string" ? target : (target.uuid ?? null);
  if (directUuid && getEntryContexts(data, directUuid).length > 0) return directUuid;

  const tokenActorUuid = parseTokenActorUuid(directUuid);
  if (tokenActorUuid && getEntryContexts(data, tokenActorUuid).length > 0) return tokenActorUuid;

  let doc = typeof target === "object" ? target : null;
  if (!doc && getActor && directUuid && !directUuid.startsWith("Compendium.")) {
    doc = getActor(directUuid) ?? (tokenActorUuid ? getActor(tokenActorUuid) : null);
  }

  if (doc?.isToken) {
    const tokenActorId = doc.token?.actorId ?? null;
    const base =
      doc.token?.baseActor ?? (tokenActorId && getActor ? getActor(`Actor.${tokenActorId}`) : null);
    if (base?.uuid && getEntryContexts(data, base.uuid).length > 0) return base.uuid;
    if (tokenActorId && getEntryContexts(data, `Actor.${tokenActorId}`).length > 0) {
      return `Actor.${tokenActorId}`;
    }
    if (base) doc = base;
  }

  const sourceUuid = compendiumSourceOf(doc);
  if (sourceUuid && getEntryContexts(data, sourceUuid).length > 0) return sourceUuid;

  const compendiumUuid = sourceUuid ?? (directUuid?.startsWith("Compendium.") ? directUuid : null);
  if (compendiumUuid && getActor) {
    for (const section of (data?.sections ?? []).toSorted((left, right) => left.sort - right.sort)) {
      for (const entry of section.creatures) {
        if (!entry.uuid.startsWith("Actor.")) continue;
        const entrySource = compendiumSourceOf(getActor(entry.uuid));
        if (entrySource === compendiumUuid) return entry.uuid;
      }
    }
  }

  return null;
}

/**
 * The (section, entry) pair a viewer should read a creature through: the
 * preferred collection when it holds the creature and the viewer may see it
 * there, otherwise the first collection the viewer can see. A player never
 * gets the settings of a copy that lives in a collection hidden from them.
 */
export function selectEntryContext(data, uuid, viewer, preferredSectionId = null) {
  const visible = getEntryContexts(data, uuid).filter(
    ({ section, entry }) =>
      isSectionVisible(section, viewer) && isCreatureEntryVisible(entry, section, viewer),
  );
  return visible.find((context) => context.section.id === preferredSectionId) ?? visible[0] ?? null;
}

/**
 * A sheet counts as locked when the creature entry or its section is locked
 * anywhere in the bestiary. Locking freezes assignments and comments for
 * everyone; the GM has to lift the lock first.
 */
export function isCreatureLocked(data, uuid) {
  return getEntryContexts(data, uuid).some(({ section, entry }) => entry.locked || section.locked);
}

export function canViewCreature(data, uuid, viewer) {
  if (!uuid) return false;
  if (isGameMaster(viewer)) return true;
  return getEntryContexts(data, uuid).some(
    ({ section, entry }) =>
      isSectionVisible(section, viewer) && isCreatureEntryVisible(entry, section, viewer),
  );
}

export function getCreatureCollections(data, uuid, viewer) {
  return getEntryContexts(data, uuid)
    .filter(
      ({ section, entry }) =>
        isSectionVisible(section, viewer) && isCreatureEntryVisible(entry, section, viewer),
    )
    .map(({ section, entry }) => ({
      sectionId: section.id,
      sectionName: section.name,
      familyName: findFamily(section, entry.familyId)?.name ?? "",
    }));
}

// ── Knowledge selectors ────────────────────────────────────────────────────

export function getKnowledgeRecord(knowledge, userId, uuid) {
  return knowledge?.users?.[userId]?.[uuid] ?? null;
}

export function getUserTier(knowledge, userId, uuid, maxTier = MAX_RESEARCH_TIER) {
  return clampKnownTier(getKnowledgeRecord(knowledge, userId, uuid)?.tier, MIN_RESEARCH_TIER, maxTier);
}

// ── Comment selectors ──────────────────────────────────────────────────────

export function canSeeComment(comment, viewer) {
  const isGM = isGameMaster(viewer);
  const id = viewerId(viewer);
  if (comment.channel === "gm") return isGM || comment.shared;
  if (comment.channel === "private") return comment.authorId === id;
  return true;
}

export function canEditComment(comment, viewer) {
  if (comment.authorId === viewerId(viewer)) return true;
  return isGameMaster(viewer) && comment.channel !== "private";
}

export function selectComments(social, uuid, viewer) {
  return normalizeSocial(social)
    .comments.filter((comment) => comment.uuid === uuid && canSeeComment(comment, viewer))
    .sort((left, right) => right.pinned - left.pinned || left.createdAt - right.createdAt);
}

// ── Command reducer ────────────────────────────────────────────────────────

/**
 * Applies one command as the user the store stamped on it (`userId`, `isGM`), and decides whether that user may
 * run it at all: a refusal throws a BestiaryCommandError, while a command that finds nothing left to change (a
 * note already deleted, a locked creature) changes nothing quietly. `sharingFacts()` describes the requester for
 * the sharing rules and is read only when a player shares.
 */
export function applyBestiaryCommand(currentState, command, dependencies = {}) {
  const maxTier = Math.max(1, safeInt(dependencies.maxTier, MAX_RESEARCH_TIER));
  const remapTarget =
    command?.type === BESTIARY_COMMANDS.REMAP_TIER_VALUES
      ? Math.max(maxTier, safeInt(command.maxNewTier, maxTier))
      : maxTier;
  const state = cloneState(currentState, Math.max(maxTier, remapTarget));
  const handler = COMMAND_HANDLERS[command?.type];
  if (!handler) throw new Error(`Unknown bestiary command: ${command?.type ?? "<empty>"}`);
  if (!command.isGM && !PLAYER_COMMANDS.has(command.type))
    throw new BestiaryCommandError("BESTIARY.Errors.GmOnly");
  if (!command.isGM && command.type === BESTIARY_COMMANDS.SHARE_KNOWLEDGE) {
    assertMayShare(dependencies.sharingFacts?.() ?? { allowed: true, mode: "always" });
  }

  const context = {
    now: dependencies.now ?? Date.now,
    generateId: dependencies.generateId ?? (() => Math.random().toString(36).slice(2, 18)),
    // Lets the authority reject ids that are not players of this world.
    isPlayerUser: dependencies.isPlayerUser ?? (() => true),
    allowedSkills: dependencies.allowedSkills ?? RESEARCH_SKILLS,
    maxTier,
  };
  const touched = handler(state, command, context) || [];
  const changed = Object.fromEntries(STORE_KEYS.map((key) => [key, touched.includes(key)]));
  for (const key of STORE_KEYS) {
    if (changed[key]) state[key].revision += 1;
  }
  return { state, changed, changedAny: STORE_KEYS.some((key) => changed[key]) };
}

function assertMayShare(facts) {
  if (!facts.allowed) throw new BestiaryCommandError("BESTIARY.Errors.SharingDisabled");
  const reason = sharingBlockReason(facts);
  if (reason) throw new BestiaryCommandError(SHARING_BLOCK_KEYS[reason]);
}

/** Only a creature this user can actually open may be researched, shared or noted. */
function assertMayView(data, uuid, userId, isGM) {
  if (!canViewCreature(data, uuid, { id: userId, isGM }))
    throw new BestiaryCommandError("BESTIARY.Errors.NoAccess");
}

const TOUCHED_DATA = ["data"];
const TOUCHED_KNOWLEDGE = ["knowledge"];
const TOUCHED_SOCIAL = ["social"];
const TOUCHED_NONE = [];

const COMMAND_HANDLERS = {
  [BESTIARY_COMMANDS.CREATE_SECTION]: handleCreateSection,
  [BESTIARY_COMMANDS.UPDATE_SECTION]: handleUpdateSection,
  [BESTIARY_COMMANDS.DELETE_SECTION]: handleDeleteSection,
  [BESTIARY_COMMANDS.TOGGLE_SECTION_VISIBILITY]: handleToggleSectionVisibility,
  [BESTIARY_COMMANDS.SET_SECTION_LOCK]: handleSetSectionLock,
  [BESTIARY_COMMANDS.REORDER_SECTIONS]: handleReorderSections,

  [BESTIARY_COMMANDS.CREATE_FAMILY]: handleCreateFamily,
  [BESTIARY_COMMANDS.UPDATE_FAMILY]: handleUpdateFamily,
  [BESTIARY_COMMANDS.DELETE_FAMILY]: handleDeleteFamily,

  [BESTIARY_COMMANDS.ADD_CREATURE]: handleAddCreature,
  [BESTIARY_COMMANDS.ADD_CREATURES]: handleAddCreatures,
  [BESTIARY_COMMANDS.REMOVE_CREATURE]: handleRemoveCreature,
  [BESTIARY_COMMANDS.TOGGLE_CREATURE_VISIBILITY]: handleToggleCreatureVisibility,
  [BESTIARY_COMMANDS.UPDATE_CREATURE_ENTRY]: handleUpdateCreatureEntry,
  [BESTIARY_COMMANDS.BULK_UPDATE_RESEARCH]: handleBulkUpdateResearch,
  [BESTIARY_COMMANDS.SET_CREATURE_LOCK]: handleSetCreatureLock,
  [BESTIARY_COMMANDS.MOVE_CREATURE]: handleMoveCreature,
  [BESTIARY_COMMANDS.IMPORT_SNAPSHOT]: handleImportSnapshot,

  [BESTIARY_COMMANDS.SET_KNOWLEDGE]: handleSetKnowledge,
  [BESTIARY_COMMANDS.RESET_KNOWLEDGE]: handleResetKnowledge,
  [BESTIARY_COMMANDS.RECORD_RESEARCH]: handleRecordResearch,
  [BESTIARY_COMMANDS.SHARE_KNOWLEDGE]: handleShareKnowledge,
  [BESTIARY_COMMANDS.REMAP_TIER_VALUES]: handleRemapTierValues,

  [BESTIARY_COMMANDS.ADD_COMMENT]: handleAddComment,
  [BESTIARY_COMMANDS.UPDATE_COMMENT]: handleUpdateComment,
  [BESTIARY_COMMANDS.DELETE_COMMENT]: handleDeleteComment,
  [BESTIARY_COMMANDS.TOGGLE_COMMENT_PIN]: handleToggleCommentPin,
};

// ── Section handlers ──

function handleCreateSection(state, command, { now, generateId }) {
  const source = command.section ?? {};
  const id = source.id || generateId();
  const maxSort = state.data.sections.reduce((max, section) => Math.max(max, section.sort), 0);
  state.data.sections.push(
    normalizeSection({
      ...source,
      id,
      sort: maxSort + 100,
      updatedAt: now(),
      families: [],
      creatures: [],
    }),
  );
  return TOUCHED_DATA;
}

function handleUpdateSection(state, command, { now }) {
  const section = findSection(state.data, command.sectionId);
  if (!section || section.locked) return TOUCHED_NONE;
  const patch = command.patch ?? {};
  if ("name" in patch) section.name = String(patch.name ?? "");
  if ("image" in patch) section.image = String(patch.image ?? "");
  if ("hidden" in patch) section.hidden = !!patch.hidden;
  section.updatedAt = now();
  return TOUCHED_DATA;
}

function handleDeleteSection(state, command) {
  const section = findSection(state.data, command.sectionId);
  if (!section || section.locked) return TOUCHED_NONE;
  state.data.sections = state.data.sections.filter((item) => item.id !== command.sectionId);
  return TOUCHED_DATA;
}

function handleToggleSectionVisibility(state, command, { now }) {
  const section = findSection(state.data, command.sectionId);
  if (!section) return TOUCHED_NONE;
  section.hidden = typeof command.hidden === "boolean" ? command.hidden : !section.hidden;
  section.updatedAt = now();
  return TOUCHED_DATA;
}

function handleSetSectionLock(state, command, { now }) {
  const section = findSection(state.data, command.sectionId);
  if (!section) return TOUCHED_NONE;
  const locked = typeof command.locked === "boolean" ? command.locked : !section.locked;
  if (section.locked === locked) return TOUCHED_NONE;
  section.locked = locked;
  section.updatedAt = now();
  return TOUCHED_DATA;
}

function handleReorderSections(state, command) {
  const order = Array.isArray(command.order) ? command.order : [];
  if (!order.length) return TOUCHED_NONE;
  let changed = false;
  order.forEach((sectionId, index) => {
    const section = findSection(state.data, sectionId);
    if (!section) return;
    const sort = index * 100;
    if (section.sort !== sort) changed = true;
    section.sort = sort;
  });
  return changed ? TOUCHED_DATA : TOUCHED_NONE;
}

// ── Family handlers ──

function handleCreateFamily(state, command, { now, generateId }) {
  const section = findSection(state.data, command.sectionId);
  if (!section || section.locked) return TOUCHED_NONE;
  const source = command.family ?? {};
  const maxSort = section.families.reduce((max, family) => Math.max(max, family.sort), 0);
  section.families.push(
    normalizeFamily({
      ...source,
      id: source.id || generateId(),
      sort: maxSort + 100,
      updatedAt: now(),
    }),
  );
  section.updatedAt = now();
  return TOUCHED_DATA;
}

function handleUpdateFamily(state, command, { now }) {
  const section = findSection(state.data, command.sectionId);
  const family = findFamily(section, command.familyId);
  if (!section || !family || section.locked) return TOUCHED_NONE;
  const patch = command.patch ?? {};
  if ("name" in patch) family.name = String(patch.name ?? "");
  if ("image" in patch) family.image = String(patch.image ?? "");
  if ("hidden" in patch) family.hidden = !!patch.hidden;
  family.updatedAt = now();
  section.updatedAt = now();
  return TOUCHED_DATA;
}

function handleDeleteFamily(state, command, { now }) {
  const section = findSection(state.data, command.sectionId);
  if (!section || section.locked || !findFamily(section, command.familyId)) return TOUCHED_NONE;
  section.families = section.families.filter((family) => family.id !== command.familyId);
  for (const entry of section.creatures) {
    if (entry.familyId === command.familyId) entry.familyId = null;
  }
  section.updatedAt = now();
  return TOUCHED_DATA;
}

// ── Creature handlers ──

function handleAddCreature(state, command, { now, maxTier }) {
  return addEntries(state, command.sectionId, [command], command.familyId, now, maxTier);
}

function handleAddCreatures(state, command, { now, maxTier }) {
  return addEntries(state, command.sectionId, command.entries ?? [], command.familyId, now, maxTier);
}

function addEntries(state, sectionId, sources, familyId, now, maxTier) {
  const section = findSection(state.data, sectionId);
  if (!section || section.locked) return TOUCHED_NONE;
  const family = familyId ? findFamily(section, familyId) : null;
  let changed = false;
  for (const source of sources) {
    const uuid = String(source?.uuid ?? "");
    if (!uuid || section.creatures.some((entry) => entry.uuid === uuid)) continue;
    section.creatures.push(
      normalizeCreatureEntry(
        {
          ...source,
          uuid,
          addedAt: now(),
          hidden: !!source.hidden,
          familyId: family?.id ?? null,
        },
        maxTier,
      ),
    );
    changed = true;
  }
  if (changed) section.updatedAt = now();
  return changed ? TOUCHED_DATA : TOUCHED_NONE;
}

function handleRemoveCreature(state, command, { now }) {
  const section = findSection(state.data, command.sectionId);
  if (!section || section.locked) return TOUCHED_NONE;
  const entry = section.creatures.find((item) => item.uuid === command.uuid);
  if (!entry || entry.locked) return TOUCHED_NONE;
  section.creatures = section.creatures.filter((item) => item.uuid !== command.uuid);
  section.updatedAt = now();
  return TOUCHED_DATA;
}

function handleToggleCreatureVisibility(state, command, { now }) {
  const section = findSection(state.data, command.sectionId);
  const entry = section?.creatures.find((item) => item.uuid === command.uuid);
  if (!entry) return TOUCHED_NONE;
  entry.hidden = typeof command.hidden === "boolean" ? command.hidden : !entry.hidden;
  section.updatedAt = now();
  return TOUCHED_DATA;
}

function handleUpdateCreatureEntry(state, command, { now, maxTier }) {
  const section = findSection(state.data, command.sectionId);
  const entry = section?.creatures.find((item) => item.uuid === command.uuid);
  if (!entry || section.locked || entry.locked) return TOUCHED_NONE;
  const patch = command.patch ?? {};

  if ("familyId" in patch) {
    const family = patch.familyId ? findFamily(section, patch.familyId) : null;
    entry.familyId = family?.id ?? null;
  }
  if ("hidden" in patch) entry.hidden = !!patch.hidden;
  if ("label" in patch) entry.label = String(patch.label ?? "");
  if ("thumb" in patch) entry.thumb = String(patch.thumb ?? "");
  if (isObject(patch.image))
    entry.image = normalizeCreatureEntry({ image: { ...entry.image, ...patch.image } }, maxTier).image;
  if (isObject(patch.research)) {
    entry.research = normalizeCreatureEntry(
      { research: { ...entry.research, ...patch.research } },
      maxTier,
    ).research;
  }
  if (isObject(patch.blockTiers)) {
    entry.blockTiers = normalizeTierMap(
      patch.replaceBlockTiers ? patch.blockTiers : { ...entry.blockTiers, ...patch.blockTiers },
      maxTier,
    );
  }
  if (isObject(patch.itemTiers)) {
    const merged = patch.replaceItemTiers
      ? { ...patch.itemTiers }
      : { ...entry.itemTiers, ...patch.itemTiers };
    for (const [key, value] of Object.entries(patch.itemTiers)) {
      if (value === null) delete merged[key];
    }
    entry.itemTiers = normalizeTierMap(merged, maxTier);
  }
  section.updatedAt = now();
  return TOUCHED_DATA;
}

/** Resolve explicit bulk scope without expanding an invalid selection to all entries. */
export function selectResearchTargets(data, { scope, sectionId, familyId }) {
  if (!["all", "section", "family"].includes(scope)) throw new Error("Invalid research scope");
  const sections =
    scope === "all" ? data.sections : data.sections.filter((section) => section.id === sectionId);
  if (scope !== "all" && !sections.length) throw new Error("Research collection not found");
  if (
    scope === "family" &&
    (familyId === undefined ||
      (familyId !== null && !sections[0].families.some((family) => family.id === familyId)))
  ) {
    throw new Error("Research family not found");
  }
  return sections.flatMap((section) =>
    section.creatures
      .filter((entry) => scope !== "family" || entry.familyId === familyId)
      .map((entry) => ({ section, entry, locked: !!section.locked || !!entry.locked })),
  );
}

/**
 * The research settings the unlocked targets share: one DC or skill set
 * ("set"), none at all ("auto"), or different ones ("mixed"). Lets the batch
 * editor open on what is already in force.
 */
export function summarizeResearchTargets(targets, { allowedSkills = null } = {}) {
  const open = targets.filter((target) => !target.locked);
  if (!open.length) return { dc: { mode: "keep" }, skills: { mode: "keep" } };
  const allowed = allowedSkills
    ? allowedSkills instanceof Set
      ? allowedSkills
      : new Set(allowedSkills)
    : null;
  const only = (values) => (values.size === 1 ? [...values][0] : undefined);
  const dc = only(new Set(open.map(({ entry }) => entry.research?.dc ?? null)));
  const skills = only(
    new Set(
      open.map(({ entry }) => {
        const raw = entry.research?.skills ?? [];
        const active = allowed ? raw.filter((skill) => allowed.has(skill)) : raw;
        return JSON.stringify((Array.isArray(active) ? active : [...active]).toSorted());
      }),
    ),
  );
  return {
    dc: dc === undefined ? { mode: "mixed" } : dc === null ? { mode: "auto" } : { mode: "set", value: dc },
    skills:
      skills === undefined
        ? { mode: "mixed" }
        : skills === "[]"
          ? { mode: "auto" }
          : { mode: "set", values: JSON.parse(skills) },
  };
}

function handleBulkUpdateResearch(state, command, { now, allowedSkills }) {
  const targets = selectResearchTargets(state.data, command);
  const patch = command.patch ?? {};
  const hasDc = Object.hasOwn(patch, "dc");
  const hasSkills = Object.hasOwn(patch, "skills");
  if (hasDc && patch.dc !== null && (!Number.isInteger(patch.dc) || patch.dc < 0 || patch.dc > 100)) {
    throw new Error("Research DC must be an integer between 0 and 100, or null for automatic");
  }
  const allowed = allowedSkills instanceof Set ? allowedSkills : new Set(allowedSkills ?? RESEARCH_SKILLS);
  if (hasSkills && (!Array.isArray(patch.skills) || patch.skills.some((skill) => !allowed.has(skill)))) {
    throw new Error("Invalid research skills");
  }
  if (!hasDc && !hasSkills) return TOUCHED_NONE;
  let changed = false;
  for (const { section, entry, locked } of targets) {
    if (locked) continue;
    const research = {
      dc: hasDc ? patch.dc : entry.research.dc,
      skills: hasSkills ? [...new Set(patch.skills)] : entry.research.skills,
    };
    if (
      research.dc === entry.research.dc &&
      JSON.stringify(research.skills) === JSON.stringify(entry.research.skills)
    )
      continue;
    entry.research = research;
    section.updatedAt = now();
    changed = true;
  }
  return changed ? TOUCHED_DATA : TOUCHED_NONE;
}

function handleSetCreatureLock(state, command, { now }) {
  const section = findSection(state.data, command.sectionId);
  const entry = section?.creatures.find((item) => item.uuid === command.uuid);
  if (!entry) return TOUCHED_NONE;
  const locked = typeof command.locked === "boolean" ? command.locked : !entry.locked;
  if (entry.locked === locked) return TOUCHED_NONE;
  entry.locked = locked;
  section.updatedAt = now();
  return TOUCHED_DATA;
}

function handleMoveCreature(state, command, { now }) {
  const section = findSection(state.data, command.sectionId);
  const entry = section?.creatures.find((item) => item.uuid === command.uuid);
  if (!entry || section.locked || entry.locked) return TOUCHED_NONE;

  const target = command.targetSectionId ? findSection(state.data, command.targetSectionId) : section;
  if (!target || target.locked) return TOUCHED_NONE;
  const family = command.targetFamilyId ? findFamily(target, command.targetFamilyId) : null;

  if (target.id === section.id) {
    if (entry.familyId === (family?.id ?? null)) return TOUCHED_NONE;
    entry.familyId = family?.id ?? null;
    section.updatedAt = now();
    return TOUCHED_DATA;
  }

  if (target.creatures.some((item) => item.uuid === entry.uuid)) return TOUCHED_NONE;
  section.creatures = section.creatures.filter((item) => item.uuid !== entry.uuid);
  target.creatures.push({ ...entry, familyId: family?.id ?? null });
  section.updatedAt = now();
  target.updatedAt = now();
  return TOUCHED_DATA;
}

/**
 * Merges an exported snapshot back in.
 * `replace` swaps every unlocked collection for the snapshot; locked ones stay
 * exactly as they are. `merge` keeps existing collections and only appends
 * what is missing — see {@link planSnapshotImport} for how sections match.
 */
function handleImportSnapshot(state, command, { now, generateId, maxTier }) {
  const { sections, imported } = importSnapshot(state.data.sections, command.payload, command.mode, {
    now,
    generateId,
    maxTier,
  });
  if (!imported) return TOUCHED_NONE;
  state.data.sections = sections;
  return TOUCHED_DATA;
}

// ── Knowledge handlers ──

/**
 * Targets come from `userIds` only. `command.userId` is stamped by the store
 * with the id of whoever issued the command, so reading it here would silently
 * redirect a GM's assignment onto the GM themselves.
 */
function handleSetKnowledge(state, command, { now, maxTier }) {
  const uuids = toArray(command.uuids ?? command.uuid);
  const userIds = toArray(command.userIds);
  if (!uuids.length || !userIds.length) return TOUCHED_NONE;

  let changed = false;
  for (const uuid of uuids) {
    if (isCreatureLocked(state.data, uuid)) continue;
    const tier = clampKnownTier(command.tier, MIN_RESEARCH_TIER, maxTier);
    for (const userId of userIds) {
      const record = ensureKnowledgeRecord(state.knowledge, userId, uuid, maxTier);
      if (record.tier === tier && record.source === (command.source ?? "gm")) continue;
      record.tier = tier;
      record.source = command.source ?? "gm";
      // Credit the acting user the store authenticated, not a client claim.
      record.grantedBy = command.userId ?? command.grantedBy ?? null;
      record.updatedAt = now();
      if (tier > MIN_RESEARCH_TIER) record.blocked = false;
      changed = true;
    }
  }
  return changed ? TOUCHED_KNOWLEDGE : TOUCHED_NONE;
}

/** Like setKnowledge, the scope comes from `userIds` only — see above. */
function handleResetKnowledge(state, command) {
  const uuids = toArray(command.uuids ?? command.uuid);
  const userIds = toArray(command.userIds);
  let changed = false;

  for (const [userId, records] of Object.entries(state.knowledge.users)) {
    if (userIds.length && !userIds.includes(userId)) continue;
    for (const uuid of Object.keys(records)) {
      if (uuids.length && !uuids.includes(uuid)) continue;
      delete records[uuid];
      changed = true;
    }
  }
  return changed ? TOUCHED_KNOWLEDGE : TOUCHED_NONE;
}

/**
 * A player rolled to identify a creature. Success raises the tier by one step;
 * a failure only records the attempt (and blocks retries when the world asks
 * for a single attempt).
 */
function handleRecordResearch(state, command, { now, maxTier }) {
  const userId = String(command.userId ?? "");
  const uuid = String(command.uuid ?? "");
  if (!userId || !uuid) return TOUCHED_NONE;
  if (isCreatureLocked(state.data, uuid)) return TOUCHED_NONE;
  assertMayView(state.data, uuid, userId, false);

  const existing = getKnowledgeRecord(state.knowledge, userId, uuid);
  if (existing?.blocked) return TOUCHED_NONE;
  if (clampKnownTier(existing?.tier, MIN_RESEARCH_TIER, maxTier) >= maxTier) return TOUCHED_NONE;
  const record = ensureKnowledgeRecord(state.knowledge, userId, uuid, maxTier);

  record.attempts += 1;
  record.lastRoll = {
    total: safeInt(command.total, 0),
    dc: safeInt(command.dc, 0),
    success: !!command.success,
    skill: String(command.skill ?? ""),
    at: now(),
  };
  if (command.success) {
    record.tier = clampKnownTier(record.tier + 1, MIN_RESEARCH_TIER, maxTier);
    record.source = "roll";
    // The tier is now earned, so it is no longer attributable to a granter.
    record.grantedBy = null;
    record.blocked = false;
  } else if (command.singleAttempt) {
    record.blocked = true;
  }
  record.updatedAt = now();
  return TOUCHED_KNOWLEDGE;
}

/**
 * Sharing never grants more than the sender knows, and never lowers what the
 * recipient already had. The record itself notes who shared it.
 */
function handleShareKnowledge(state, command, { now, isPlayerUser, maxTier }) {
  const fromUserId = String(command.userId ?? "");
  const uuid = String(command.uuid ?? "");
  const targets = [...new Set(toArray(command.toUserIds ?? command.toUserId))].filter(
    (id) => id && id !== fromUserId && isPlayerUser(id),
  );
  if (!fromUserId || !uuid || !targets.length) return TOUCHED_NONE;
  if (isCreatureLocked(state.data, uuid)) return TOUCHED_NONE;
  assertMayView(state.data, uuid, fromUserId, !!command.isGM);

  const senderTier = getUserTier(state.knowledge, fromUserId, uuid, maxTier);
  if (senderTier <= MIN_RESEARCH_TIER) return TOUCHED_NONE;
  const offered = Math.min(senderTier, clampKnownTier(command.tier ?? senderTier, senderTier, maxTier));

  let changed = false;
  for (const toUserId of targets) {
    const record = ensureKnowledgeRecord(state.knowledge, toUserId, uuid, maxTier);
    if (record.tier >= offered) continue;
    record.tier = offered;
    record.source = "share";
    record.grantedBy = fromUserId;
    record.blocked = false;
    record.updatedAt = now();
    changed = true;
  }
  return changed ? TOUCHED_KNOWLEDGE : TOUCHED_NONE;
}

function handleRemapTierValues(state, command, { maxTier }) {
  const valueMap =
    command.valueMap instanceof Map
      ? command.valueMap
      : new Map(Object.entries(command.valueMap ?? {}).map(([k, v]) => [Number(k), Number(v)]));
  const maxNewTier = Math.max(1, safeInt(command.maxNewTier, maxTier));
  const touched = [];
  let dataChanged = false;
  let knowledgeChanged = false;

  for (const section of state.data.sections) {
    for (const entry of section.creatures) {
      const nextBlocks = remapTierMap(entry.blockTiers, valueMap, maxNewTier);
      const nextItems = remapTierMap(entry.itemTiers, valueMap, maxNewTier);
      if (
        JSON.stringify(nextBlocks) !== JSON.stringify(entry.blockTiers) ||
        JSON.stringify(nextItems) !== JSON.stringify(entry.itemTiers)
      ) {
        entry.blockTiers = nextBlocks;
        entry.itemTiers = nextItems;
        dataChanged = true;
      }
    }
  }

  for (const records of Object.values(state.knowledge.users)) {
    for (const record of Object.values(records)) {
      const nextTier = clampKnownTier(
        remapTierValue(record.tier, valueMap, maxNewTier),
        MIN_RESEARCH_TIER,
        maxNewTier,
      );
      if (nextTier !== record.tier) {
        record.tier = nextTier;
        knowledgeChanged = true;
      }
    }
  }

  if (dataChanged) touched.push("data");
  if (knowledgeChanged) touched.push("knowledge");
  return touched;
}

function ensureKnowledgeRecord(knowledge, userId, uuid, maxTier = MAX_RESEARCH_TIER) {
  const bucket = (knowledge.users[userId] ??= {});
  return (bucket[uuid] ??= normalizeKnowledgeRecord({}, maxTier));
}

// ── Comment handlers ──

function handleAddComment(state, command, { now, generateId }) {
  const uuid = String(command.uuid ?? "");
  const text = String(command.text ?? "").trim();
  const authorId = String(command.userId ?? "");
  if (!uuid || !text || !authorId) return TOUCHED_NONE;
  if (isCreatureLocked(state.data, uuid)) return TOUCHED_NONE;
  // Notes belong to bestiary entries the author can open, nothing else.
  if (!getEntryContexts(state.data, uuid).length) return TOUCHED_NONE;
  assertMayView(state.data, uuid, authorId, !!command.isGM);

  const channel = COMMENT_CHANNELS.includes(command.channel) ? command.channel : "private";
  if (channel === "gm" && !command.isGM) throw new BestiaryCommandError("BESTIARY.Errors.GmChannel");

  state.social.comments.push(
    normalizeComment({
      id: generateId(),
      uuid,
      authorId,
      channel,
      shared: channel === "gm" ? !!command.shared : false,
      text,
      createdAt: now(),
    }),
  );
  return TOUCHED_SOCIAL;
}

function handleUpdateComment(state, command, { now }) {
  const comment = state.social.comments.find((item) => item.id === command.commentId);
  if (!comment || isCreatureLocked(state.data, comment.uuid)) return TOUCHED_NONE;
  if (!canEditComment(comment, { id: command.userId, isGM: command.isGM })) {
    throw new BestiaryCommandError("BESTIARY.Errors.NotYourNote");
  }

  const patch = command.patch ?? {};
  let changed = false;
  if ("text" in patch) {
    const text = String(patch.text ?? "").trim();
    if (text && text !== comment.text) {
      comment.text = text;
      changed = true;
    }
  }
  if ("shared" in patch && comment.channel === "gm" && command.isGM && comment.shared !== !!patch.shared) {
    comment.shared = !!patch.shared;
    changed = true;
  }
  if (changed) comment.editedAt = now();
  return changed ? TOUCHED_SOCIAL : TOUCHED_NONE;
}

function handleDeleteComment(state, command) {
  const comment = state.social.comments.find((item) => item.id === command.commentId);
  if (!comment || isCreatureLocked(state.data, comment.uuid)) return TOUCHED_NONE;
  if (!canEditComment(comment, { id: command.userId, isGM: command.isGM })) {
    throw new BestiaryCommandError("BESTIARY.Errors.NotYourNote");
  }
  state.social.comments = state.social.comments.filter((item) => item.id !== command.commentId);
  return TOUCHED_SOCIAL;
}

function handleToggleCommentPin(state, command) {
  const comment = state.social.comments.find((item) => item.id === command.commentId);
  if (!comment || isCreatureLocked(state.data, comment.uuid)) return TOUCHED_NONE;
  comment.pinned = !comment.pinned;
  return TOUCHED_SOCIAL;
}

// ── Utilities ──────────────────────────────────────────────────────────────

function cloneState(state, maxTier = MAX_RESEARCH_TIER) {
  const source = state ?? {};
  return {
    data: normalizeBestiaryData(source.data, maxTier),
    knowledge: normalizeKnowledge(source.knowledge, maxTier),
    social: normalizeSocial(source.social),
  };
}

function isObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function safeInt(value, fallback) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.trunc(numeric) : fallback;
}

function clampPercent(value, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(0, Math.min(100, Math.round(numeric)));
}

function toArray(value) {
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  return value ? [String(value)] : [];
}

// ── Sharing window ───────────────────────────────────────────────────────────

export const SHARING_WINDOWS = Object.freeze(["always", "outOfCombat", "afterRest"]);
export const SHARING_BLOCK_KEYS = Object.freeze({
  inCombat: "BESTIARY.Share.InCombat",
  needsRest: "BESTIARY.Share.NeedsRest",
});

/**
 * Why a player may not share right now, or null. Telling the party about a
 * creature takes time: never during a fight and, in "afterRest" worlds, only
 * once the character has rested since it last fought. An unknown mode falls
 * back to the out-of-combat rule.
 */
export function sharingBlockReason({ mode, inCombat, restedAt = 0, foughtAt = 0 }) {
  if (mode === "always") return null;
  if (inCombat) return "inCombat";
  if (mode === "afterRest" && !(Number(restedAt) > Number(foughtAt))) return "needsRest";
  return null;
}
