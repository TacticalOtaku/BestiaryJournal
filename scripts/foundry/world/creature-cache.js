import { getEntryContexts } from "../../core/bestiary-domain.js";
import { extractCreatureData, extractCreatureSummary } from "../../integrations/dnd5e.js";
import { getBestiaryData } from "../bestiary-store.js";
import { resolveUuid } from "../foundry-runtime.js";
import { log } from "../../core/logger.js";

/**
 * Per-client cache of extracted creature data. Every bestiary refresh used to
 * re-read and re-enrich every actor; now an actor is processed once and only
 * again after it (or anything embedded in it) actually changes.
 */
const cache = new Map();

function cacheKey(uuid, mode) {
  return `${uuid}|${mode}`;
}

function cachedExtract(uuid, mode, extractor) {
  const key = cacheKey(uuid, mode);
  if (!cache.has(key)) {
    const pending = resolveUuid(uuid)
      .then((actor) => (actor ? extractor(actor) : null))
      .catch((error) => {
        cache.delete(key);
        throw error;
      });
    cache.set(key, pending);
  }
  return cache.get(key);
}

async function resolveCreatureBatch(uuids, getter) {
  const settled = await Promise.allSettled(uuids.map(getter));
  return new Map(
    uuids.map((uuid, index) => {
      const outcome = settled[index];
      if (outcome.status === "rejected") {
        log.warn(`Could not resolve actor UUID ${uuid}`, outcome.reason);
        return [uuid, null];
      }
      return [uuid, outcome.value];
    }),
  );
}

/** @returns {Promise<object|null>} creature data, or null when the actor is gone */
export function getCreatureData(uuid, { enrich = false } = {}) {
  return cachedExtract(uuid, enrich ? "rich" : "plain", (actor) => extractCreatureData(actor, { enrich }));
}

/** Lightweight creature summary for grids and rosters, reusing cached full entries if already loaded. */
export function getCreatureSummary(uuid) {
  for (const mode of ["rich", "plain"]) {
    const key = cacheKey(uuid, mode);
    if (cache.has(key)) return cache.get(key);
  }
  return cachedExtract(uuid, "summary", extractCreatureSummary);
}

/** Resolves many creatures at once instead of one after another. */
export function getCreatureDataMany(uuids) {
  return resolveCreatureBatch(uuids, (uuid) => getCreatureData(uuid));
}

/** Resolves lightweight summaries for many creatures at once. */
export function getCreatureSummaries(uuids) {
  return resolveCreatureBatch(uuids, (uuid) => getCreatureSummary(uuid));
}

function invalidateCreature(uuid) {
  if (!uuid) return;
  cache.delete(cacheKey(uuid, "summary"));
  cache.delete(cacheKey(uuid, "plain"));
  cache.delete(cacheKey(uuid, "rich"));
}

function owningActor(document) {
  let current = document;
  while (current) {
    if (current.documentName === "Actor") return current;
    current = current.parent;
  }
  return null;
}

/** A changed actor that sits in the bestiary also redraws the open windows showing it. */
function invalidate(document) {
  const actor = owningActor(document);
  if (!actor || (actor.type && actor.type !== "npc")) return;
  const uuid = actor.uuid;
  invalidateCreature(uuid);
  if (uuid && getEntryContexts(getBestiaryData(), uuid).length) {
    Hooks.callAll("bestiaryJournalRefresh", { changed: { creatures: true }, uuids: [uuid] });
  }
}
for (const hook of [
  "updateActor",
  "deleteActor",
  "createItem",
  "updateItem",
  "deleteItem",
  "createActiveEffect",
  "updateActiveEffect",
  "deleteActiveEffect",
]) {
  Hooks.on(hook, invalidate);
}
