import { MAX_RESEARCH_TIER, MIN_RESEARCH_TIER, clampKnownTier, clampTier } from "./research-model.js";

/**
 * Schema normalization and empty-state factory for bestiary stores:
 *   data      – sections, families, creature entries, locks, tier overrides
 *   knowledge – what each user has researched
 *   social    – comments
 */

export const COMMENT_CHANNELS = Object.freeze(["gm", "private", "party"]);
const IMAGE_SOURCES = Object.freeze(["portrait", "token"]);
const IMAGE_FITS = Object.freeze(["auto", "contain", "cover"]);

export function normalizeBestiaryData(value, maxTier = MAX_RESEARCH_TIER) {
  const source = isObject(value) ? value : {};
  const sections = Array.isArray(source.sections) ? source.sections : [];
  return {
    revision: safeInt(source.revision, 0),
    sections: sections.map((section, index) => normalizeSection(section, index, maxTier)),
  };
}

export function normalizeSection(value, index = 0, maxTier = MAX_RESEARCH_TIER) {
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

export function normalizeFamily(value, index = 0) {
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

export function normalizeCreatureEntry(value, maxTier = MAX_RESEARCH_TIER) {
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

export function normalizeTierMap(value, maxTier = MAX_RESEARCH_TIER) {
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

export function normalizeKnowledgeRecord(value, maxTier = MAX_RESEARCH_TIER) {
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

export function normalizeComment(value) {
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

export function isObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function safeInt(value, fallback) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.trunc(numeric) : fallback;
}

export function clampPercent(value, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(0, Math.min(100, Math.round(numeric)));
}
