import { log } from "../core/logger.js";

function localize(key) {
  return game.i18n.localize(key);
}

function hasTranslation(key) {
  return !!game.i18n.has?.(key);
}

export function getDnd5eConfig() {
  return CONFIG.DND5E ?? {};
}

// ── Text enrichment ──

export async function enrichText(text, options = {}) {
  if (!text) return "";
  try {
    const relativeTo = options.item ?? options.actor ?? undefined;
    return await foundry.applications.ux.TextEditor.implementation.enrichHTML(text, {
      secrets: false,
      documents: true,
      links: true,
      rolls: true,
      embeds: true,
      relativeTo,
      rollData: options.actor?.getRollData?.() ?? {},
    });
  } catch (e) {
    log.warn("Failed to enrich HTML text", e);
    // The raw text still holds GM secret blocks, so show nothing rather than leak them.
    return "";
  }
}

// ── NPC data extraction ──

/** Lightweight vitals/identity subset needed for library grids, knowledge boards, and notices. */
export function extractCreatureSummary(actor) {
  const system = actor.system ?? {};
  return {
    id: actor.id,
    uuid: actor.uuid,
    name: actor.name,
    img: actor.img,
    prototypeToken: actor.prototypeToken?.texture?.src ?? actor.img,
    ...extractMovement(system),
    ...extractIdentityAndVitals(system),
  };
}

export async function extractCreatureData(actor, { enrich = false } = {}) {
  const system = actor.system ?? {};
  const creature = {
    ...extractCreatureSummary(actor),
    ...extractAbilitiesAndSkills(system),
    ...extractTraitsAndSenses(system),
    damageModifications: extractDamageModifications(actor),
    ...categorizeActorItems(actor),
    // dnd5e keeps a player-facing biography next to the full one; prefer it
    // when the GM wrote one, otherwise fall back to the main text (its
    // secret blocks are stripped during enrichment).
    biography: system.details?.biography?.public || system.details?.biography?.value || "",
  };
  return enrich ? enrichCreatureData(creature, actor) : stripCreatureDocuments(creature);
}

function extractAbilitiesAndSkills(system) {
  const dnd5e = getDnd5eConfig();
  const abilities = {};
  for (const [key, ability] of Object.entries(system.abilities ?? {})) {
    const value = _numericValue(ability.value) ?? 10;
    const mod = _numericValue(ability.mod) ?? Math.floor((value - 10) / 2);
    abilities[key] = {
      value,
      mod,
      save: _numericValue(ability.save) ?? mod,
      label: localizeDndLabel("Abilities", dnd5e.abilities, key, key.toUpperCase()),
    };
  }

  const skills = {};
  for (const [key, skill] of Object.entries(system.skills ?? {})) {
    if (Number(skill.value ?? 0) <= 0) continue;
    skills[key] = {
      label: localizeDndLabel("Skills", dnd5e.skills, key, key),
      total: skill.total,
      value: skill.value,
    };
  }
  return { abilities, skills };
}

function extractMovement(system) {
  const movement = system.attributes?.movement ?? {};
  const rawSpeeds = movement.speeds ?? {};
  const speeds = {};
  for (const key of ["walk", "burrow", "climb", "fly", "swim"]) {
    const numeric = Number(rawSpeeds[key]);
    if (Number.isFinite(numeric) && numeric > 0) speeds[key] = numeric;
  }

  const movementTraits = [];
  if (movement.hover) movementTraits.push(localize("BESTIARY.HoverMovement"));
  if (typeof movement.special === "string" && movement.special.trim()) {
    movementTraits.push(`${localize("BESTIARY.SpeedSpecial")}: ${movement.special.trim()}`);
  }
  const ignoredTerrain = movement.ignoredDifficultTerrain;
  if (ignoredTerrain === true || ignoredTerrain?.size > 0 || ignoredTerrain?.length > 0) {
    movementTraits.push(localize("BESTIARY.IgnoresDifficultTerrain"));
  }
  return { speeds, speedUnits: movement.units ?? "ft", movementTraits };
}

function extractTraitsAndSenses(system) {
  const dnd5e = getDnd5eConfig();
  const sensesData = system.attributes?.senses ?? {};
  const senseRanges = sensesData.ranges ?? {};
  const senses = Object.fromEntries(Object.entries(senseRanges).filter(([, value]) => !!value));
  if (sensesData.special) senses.special = sensesData.special;

  return {
    resistances: _traitArray(system.traits?.dr, dnd5e.damageTypes, "DamageTypes"),
    immunities: _traitArray(system.traits?.di, dnd5e.damageTypes, "DamageTypes"),
    vulnerabilities: _traitArray(system.traits?.dv, dnd5e.damageTypes, "DamageTypes"),
    conditionImmunities: _traitArray(system.traits?.ci, dnd5e.conditionTypes, "Conditions"),
    languages: _traitArray(system.traits?.languages, dnd5e.languages, "Languages"),
    senses,
    senseUnits: sensesData.units ?? "ft",
  };
}

/**
 * Flat amounts dnd5e adds to incoming damage of a type (negative reduces it),
 * evaluated the way the actor sheet shows them. One amount on every damage
 * type reads as "all damage".
 */
function extractDamageModifications(actor) {
  const damageTypes = getDnd5eConfig().damageTypes ?? {};
  const amounts = actor.system?.traits?.dm?.amount ?? {};
  const rollData = actor.getRollData?.({ deterministic: true }) ?? {};
  const simplify = globalThis.dnd5e?.utils?.simplifyBonus;
  const totals = Object.entries(amounts)
    .map(([key, formula]) => ({
      key,
      amount: simplify ? simplify(formula, rollData) : Number(formula) || 0,
    }))
    .filter(({ amount }) => Number.isFinite(amount) && amount !== 0);
  const typeKeys = Object.keys(damageTypes);
  const coversAll =
    typeKeys.length > 1 &&
    totals.length === typeKeys.length &&
    totals.every(({ amount }) => amount === totals[0].amount);
  const describe = (label, amount) => ({
    label,
    amount,
    text: `${label} ${amount > 0 ? "+" : "−"}${Math.abs(amount)}`,
  });
  if (coversAll) return [describe(localize("BESTIARY.DamageAll"), totals[0].amount)];
  return totals.map(({ key, amount }) =>
    describe(localizeDndLabel("DamageTypes", damageTypes, key, key), amount),
  );
}

function extractIdentityAndVitals(system) {
  const dnd5e = getDnd5eConfig();
  const cr = system.details?.cr ?? 0;
  const creatureTypeKey = system.details?.type?.value ?? "";
  return {
    cr,
    xp: system.details?.xp?.value ?? dnd5e.CR_EXP_LEVELS?.[cr] ?? 0,
    creatureTypeKey,
    creatureType: localizeDndLabel("CreatureTypes", dnd5e.creatureTypes, creatureTypeKey, creatureTypeKey),
    creatureSubtype: system.details?.type?.subtype ?? "",
    size: localizeDndLabel("Sizes", dnd5e.actorSizes, system.traits?.size, system.traits?.size ?? ""),
    alignment: system.details?.alignment ?? "",
    hp: {
      value: system.attributes?.hp?.value ?? 0,
      max: system.attributes?.hp?.max ?? 0,
      formula: system.attributes?.hp?.formula ?? "",
    },
    ac: {
      value: system.attributes?.ac?.value ?? 10,
      label: system.attributes?.ac?.label ?? "",
    },
  };
}

function categorizeActorItems(actor) {
  const buckets = {
    features: [],
    actions: [],
    inventory: [],
    bonusActions: [],
    reactions: [],
    legendaryActions: [],
    spells: [],
  };
  for (const item of actor.items ?? []) {
    categorizeItem(item, createItemData(item), buckets);
  }
  return buckets;
}

function createItemData(item) {
  return {
    id: item.id,
    uuid: item.uuid,
    name: item.name,
    description: item.system.description?.value ?? "",
    img: item.img,
    _item: item,
    ...extractItemMeta(item),
  };
}

function categorizeItem(item, itemData, buckets) {
  if (item.type === "spell") {
    buckets.spells.push({
      ...itemData,
      level: item.system.level,
      school: item.system.school,
    });
    return;
  }

  const activation = _collectionValues(item.system.activities)[0]?.activation?.type;
  if (activation === "bonus") return buckets.bonusActions.push(itemData);
  if (activation === "reaction") return buckets.reactions.push(itemData);
  if (activation === "legendary") return buckets.legendaryActions.push(itemData);
  if (activation === "action" || activation === "attack") return buckets.actions.push(itemData);

  const inventoryTypes = ["equipment", "consumable", "tool", "loot", "container", "weapon"];
  if (inventoryTypes.includes(item.type)) return buckets.inventory.push(itemData);
  if (item.type === "feat" && item.system.type?.value === "legendary") {
    return buckets.legendaryActions.push(itemData);
  }
  return buckets.features.push(itemData);
}

async function enrichCreatureData(creature, actor) {
  const listKeys = [
    "features",
    "actions",
    "inventory",
    "bonusActions",
    "reactions",
    "legendaryActions",
    "spells",
  ];
  const enrichedLists = await Promise.all(listKeys.map((key) => enrichItemList(creature[key], actor)));
  const result = { ...creature };
  listKeys.forEach((key, index) => {
    result[key] = enrichedLists[index];
  });
  result.biography = await enrichText(creature.biography, { actor });
  return result;
}

function enrichItemList(list, actor) {
  return Promise.all(
    list.map(async (entry) => {
      const description = await enrichText(entry.description, {
        actor,
        item: entry._item,
      });
      const { _item, ...rest } = entry;
      return { ...rest, description };
    }),
  );
}

function stripCreatureDocuments(creature) {
  const strip = (list) => list.map(({ _item, ...rest }) => rest);
  return {
    ...creature,
    features: strip(creature.features),
    actions: strip(creature.actions),
    inventory: strip(creature.inventory),
    bonusActions: strip(creature.bonusActions),
    reactions: strip(creature.reactions),
    legendaryActions: strip(creature.legendaryActions),
    spells: strip(creature.spells),
  };
}

function extractItemMeta(item) {
  const system = item.system ?? {};
  const labels = item.labels ?? {};
  const activities = extractItemActivities(item);
  const collector = createMetaCollector();
  const context = { item, system, labels, activities, ...collector };
  const handler = ITEM_META_HANDLERS[item.type] ?? appendDefaultItemMeta;
  handler(context);
  if (!collector.tags.length && activities.length) {
    collector.pushTag("BESTIARY.ItemActivation", collectActivationSummary(activities));
  }

  return {
    tags: collector.tags,
    stats: collector.stats,
    activities,
  };
}

const ITEM_META_HANDLERS = {
  weapon: appendWeaponMeta,
  equipment: appendEquipmentMeta,
  consumable: appendEquipmentMeta,
  tool: appendEquipmentMeta,
  loot: appendEquipmentMeta,
  container: appendEquipmentMeta,
  feat: appendFeatMeta,
};

function createMetaCollector() {
  const tags = [];
  const stats = [];
  return {
    tags,
    stats,
    pushTag(label, value, options = {}) {
      if (value === null || value === undefined || value === "") return;
      tags.push({ label, value: String(value), isAccent: !!options.isAccent });
    },
    pushStat(label, value) {
      if (value === null || value === undefined || value === "") return;
      stats.push({ label, value: String(value) });
    },
  };
}

function appendWeaponMeta({ item, system, labels, activities, pushTag, pushStat }) {
  pushTag("BESTIARY.ItemType", localizeItemType(item.type, system.type?.value ?? labels.weaponType));
  pushTag("BESTIARY.ItemRange", labels.range ?? formatRange(system.range));
  pushTag("BESTIARY.ItemDamage", labels.damageTypes ?? collectDamageSummary(activities));
  pushTag("BESTIARY.ItemProperties", joinList(collectWeaponProperties(system)), { isAccent: true });
  pushStat("BESTIARY.ItemQuantity", system.quantity);
  pushStat("BESTIARY.ItemWeight", formatWeight(system.weight, labels.weight));
}

function appendEquipmentMeta({ item, system, labels, pushTag, pushStat }) {
  pushTag("BESTIARY.ItemType", localizeItemType(item.type, system.type?.value ?? labels.itemType));
  pushTag("BESTIARY.ItemProperties", joinList(collectEquipmentProperties(item, system)), { isAccent: true });
  pushStat("BESTIARY.ItemQuantity", system.quantity);
  pushStat("BESTIARY.ItemWeight", formatWeight(system.weight, labels.weight));
  pushStat("BESTIARY.ItemUses", formatUses(system.uses));
}

function appendFeatMeta({ item, system, labels, activities, pushTag, pushStat }) {
  pushTag("BESTIARY.ItemType", localizeItemType(item.type, system.type?.value ?? labels.featType));
  pushTag("BESTIARY.ItemActivation", labels.activation ?? collectActivationSummary(activities));
  pushTag("BESTIARY.ItemRange", labels.range ?? formatRange(system.range));
  pushTag("BESTIARY.ItemProperties", joinList(collectFeatProperties(system, activities)), { isAccent: true });
  pushStat("BESTIARY.ItemUses", formatUses(system.uses));
}

function appendDefaultItemMeta({ item, system, labels, activities, pushTag, pushStat }) {
  pushTag("BESTIARY.ItemType", localizeItemType(item.type, system.type?.value ?? labels.itemType));
  pushTag("BESTIARY.ItemActivation", labels.activation ?? collectActivationSummary(activities));
  pushStat("BESTIARY.ItemUses", formatUses(system.uses));
}

export function extractItemActivities(item) {
  const activities = _collectionValues(item.system?.activities);
  return activities.map((activity, index) => {
    const activationType = activity?.activation?.type ?? "";
    const actionType = activity?.type ?? "";
    const attack = formatActivityAttack(activity);
    const damage = formatActivityDamage(activity);
    const save = formatActivitySave(activity);
    const range = _labelText(activity?.labels?.range) || formatRange(activity?.range);
    const target = _labelText(activity?.labels?.target) || formatTarget(activity?.target);
    const cost = activity?.activation?.value;

    return {
      id: activity?.id ?? `${item.id}-activity-${index}`,
      name: activity?.name ?? localizeActivityType(actionType || activationType || "activity"),
      typeLabel: localizeActivityType(actionType || activationType || "activity"),
      activationLabel: localizeActivationType(activationType, cost, activity?.labels?.activation),
      attack,
      damage,
      save,
      range,
      target,
    };
  });
}

function _collectionValues(collection) {
  if (!collection) return [];
  if (typeof collection.values === "function") return [...collection.values()];
  return Object.values(collection);
}

/** The full to-hit dnd5e prepares; `attack.bonus` is only the extra bonus on top of it. */
function formatActivityAttack(activity) {
  return activity?.labels?.toHit ?? "";
}

/** dnd5e's damage labels resolve @mod and name the types (parts keep them in a `types` Set). */
function formatActivityDamage(activity) {
  const labels = activity?.labels?.damage;
  return Array.isArray(labels)
    ? labels
        .map((damage) => damage?.label)
        .filter(Boolean)
        .join(", ")
    : "";
}

function formatActivitySave(activity) {
  const save = activity?.save;
  if (!save) return "";
  const dc = save.dc?.value ?? "";
  // dnd5e keeps the save abilities in a Set; one save may allow several.
  const abilities = save.ability instanceof Set ? [...save.ability] : [save.ability].filter(Boolean);
  const pieces = [];
  if (abilities.length) pieces.push(abilities.map(localizeAbilityShort).join("/"));
  if (dc !== "") pieces.push(`DC ${dc}`);
  return pieces.join(" ");
}

function formatRange(range) {
  if (!range) return "";
  const value = range.value ?? range.reach ?? "";
  const long = range.long ?? "";
  const units = formatDistanceUnit(range.units ?? "");
  if (!value && !long) return "";
  if (value && long) return `${value}/${long}${units ? ` ${units}` : ""}`;
  return `${value || long}${units ? ` ${units}` : ""}`;
}

function formatTarget(target) {
  if (!target) return "";
  const prepared = _labelText(target.template?.label ?? target.affects?.labels?.sheet);
  if (prepared) return prepared;

  const tpl = target.template;
  if (tpl?.type) {
    const parts = [];
    if (tpl.count && Number(tpl.count) > 1) parts.push(`${tpl.count} ×`);
    if (tpl.size) {
      const unit = formatDistanceUnit(tpl.units ?? "");
      parts.push(unit ? `${tpl.size} ${unit}` : String(tpl.size));
    }
    parts.push(_labelText(getDnd5eConfig().areaTargetTypes?.[tpl.type]?.label) || tpl.type);
    return parts.filter(Boolean).join(" ");
  }

  const affects = target.affects;
  if (!affects?.type && !affects?.count) return "";
  return [affects.count, localizeTargetType(affects.type)].filter(Boolean).join(" ");
}

function formatUses(uses) {
  if (!uses) return "";
  const max = uses.max;
  if (max === "" || max === null || max === undefined || !Number(max)) return "";
  const spent = Number(uses.spent || 0);
  return `${Math.max(Number(max) - spent, 0)}/${max}`;
}

function formatWeight(weight, fallback = "") {
  if (!weight || typeof weight !== "object") return _labelText(fallback);
  const value = _numericValue(weight.value);
  if (!value) return _labelText(fallback);
  const unit = _weightUnitLabel(weight.units);
  return unit ? `${value} ${unit}` : String(value);
}

function _weightUnitLabel(unit) {
  if (!unit) return "";
  const key = String(unit).toLowerCase();
  if (key === "lb") return localize("BESTIARY.UnitPounds");
  if (key === "kg") return localize("BESTIARY.UnitKilograms");
  if (key === "tn") return localize("BESTIARY.UnitTons");
  return _labelText(getDnd5eConfig().weightUnits?.[unit]?.abbreviation) || String(unit);
}

function collectDamageSummary(activities) {
  return joinList(activities.map((a) => a.damage).filter(Boolean));
}

function collectActivationSummary(activities) {
  return joinList(activities.map((a) => a.activationLabel).filter(Boolean));
}

function collectItemProperties(system) {
  const raw = system?.properties;
  if (!raw || typeof raw[Symbol.iterator] !== "function") return [];
  return [...raw].filter(Boolean).map(localizeProperty);
}

function collectWeaponProperties(system) {
  return collectItemProperties(system);
}

function collectEquipmentProperties(item, system) {
  const props = [];
  if (system.armor?.value) props.push(`${localize("BESTIARY.AC")} ${system.armor.value}`);
  if (system.armor?.type) props.push(localizeItemType(item.type, system.armor.type));
  if (system.equipped) props.push(localize("BESTIARY.ItemEquipped"));
  if (system.attuned) props.push(localize("BESTIARY.ItemAttuned"));
  const rarities =
    system.rarities instanceof Set ? [...system.rarities] : system.rarity ? [system.rarity] : [];
  for (const rarity of rarities) {
    props.push(localizeRarity(rarity));
  }
  for (const prop of collectItemProperties(system)) {
    if (!props.includes(prop)) props.push(prop);
  }
  return props;
}

function collectFeatProperties(system, activities) {
  const props = [];
  if (system.requirements) props.push(system.requirements);
  const activationSummary = collectActivationSummary(activities);
  if (activationSummary) props.push(activationSummary);
  return props;
}

function joinList(values) {
  return values.filter(Boolean).join(", ");
}

function localizeItemType(baseType, subtype) {
  const dnd5e = getDnd5eConfig();
  if (subtype) {
    const configMap = {
      weapon: dnd5e.weaponTypes,
      equipment: dnd5e.equipmentTypes,
      consumable: dnd5e.consumableTypes,
      tool: dnd5e.toolTypes,
      loot: dnd5e.miscEquipmentTypes,
      feat: dnd5e.featureTypes,
    };
    const localized = configMap[baseType]?.[subtype]?.label ?? configMap[baseType]?.[subtype];
    if (localized) return localized;
  }
  const key = `TYPES.Item.${baseType}`;
  return hasTranslation(key) ? localize(key) : baseType;
}

function localizeActivityType(type) {
  const map = {
    action: "BESTIARY.ActivityAction",
    attack: "BESTIARY.ActivityAttack",
    bonus: "BESTIARY.ActivityBonus",
    reaction: "BESTIARY.ActivityReaction",
    legendary: "BESTIARY.ActivityLegendary",
    save: "BESTIARY.ActivitySave",
    utility: "BESTIARY.ActivityUtility",
    heal: "BESTIARY.ActivityHeal",
    summon: "BESTIARY.ActivitySummon",
    enchant: "BESTIARY.ActivityEnchant",
    cast: "BESTIARY.ActivityCast",
    activity: "BESTIARY.Activity",
  };
  if (map[type]) return localize(map[type]);
  const dnd5eTitle = _labelText(getDnd5eConfig().activityTypes?.[type]?.documentClass?.metadata?.title);
  return dnd5eTitle || localize(map.activity);
}

function localizeActivationType(type, value, preparedLabel = "") {
  if (!type || type === "none") return _labelText(preparedLabel);
  const map = {
    action: "BESTIARY.ActivityAction",
    bonus: "BESTIARY.ActivityBonus",
    reaction: "BESTIARY.ActivityReaction",
    legendary: "BESTIARY.ActivityLegendary",
  };
  // The module's own wording for the common types, dnd5e's prepared/config labels for everything else.
  if (map[type]) {
    const label = localize(map[type]);
    return value && Number(value) > 1 ? `${value} ${label}` : label;
  }
  return (
    _labelText(preparedLabel) || _labelText(getDnd5eConfig().activityActivationTypes?.[type]?.label) || type
  );
}

function localizeTargetType(type) {
  if (!type) return "";
  const targetTypes = getDnd5eConfig().targetTypes;
  return targetTypes?.[type]?.label ?? targetTypes?.[type] ?? type;
}

function localizeAbilityShort(ability) {
  const abilities = getDnd5eConfig().abilities;
  return abilities?.[ability]?.abbreviation ?? abilities?.[ability]?.label ?? String(ability).toUpperCase();
}

function localizeProperty(key) {
  const properties = getDnd5eConfig().itemProperties;
  return properties?.[key]?.label ?? properties?.[key] ?? key;
}

function localizeRarity(rarity) {
  return getDnd5eConfig().itemRarity?.[rarity] ?? rarity;
}

export function formatDistanceUnit(unit) {
  if (!unit) return "";
  const map = {
    ft: localize("BESTIARY.UnitFeet"),
    mi: localize("BESTIARY.UnitMiles"),
    m: localize("BESTIARY.UnitMeters"),
  };
  return map[unit] ?? unit;
}

function _traitArray(trait, config = {}, category = "") {
  if (!trait) return [];
  const result = new Set();
  if (trait.value) {
    for (const value of trait.value) {
      const key = _traitKey(value);
      const fallback = _labelText(value?.label ?? value?.name ?? key);
      const label = localizeDndLabel(category, config, key, fallback);
      if (label) result.add(label);
    }
  }
  if (typeof trait.custom === "string") {
    for (const custom of trait.custom.split(";")) {
      const value = custom.trim();
      if (value) result.add(value);
    }
  }
  return [...result];
}

function _traitKey(value) {
  if (value === null || value === undefined) return "";
  if (typeof value !== "object") return String(value);
  const key = value.value ?? value.key ?? value.id ?? value.type ?? value.name;
  return typeof key === "object" ? _traitKey(key) : String(key ?? "");
}

function _labelText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number") {
    const text = String(value);
    return hasTranslation(text) ? localize(text) : text;
  }
  if (typeof value === "object") {
    return _labelText(value.label ?? value.name ?? value.value ?? value.key ?? value.id);
  }
  return "";
}

function _numericValue(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : null;
  }
  if (value && typeof value === "object") {
    for (const key of ["total", "value", "mod", "bonus"]) {
      if (!(key in value)) continue;
      const numeric = _numericValue(value[key]);
      if (numeric !== null) return numeric;
    }
  }
  return null;
}

export function localizeConfigLabel(config, key, fallback = "") {
  if (!key) return _labelText(fallback);
  const configured = _configEntry(config, key);
  return _labelText(configured?.label ?? configured?.name ?? configured) || _labelText(fallback);
}

/** dnd5e nests some catalogues (languages: standard → children → common), so a key may sit at any depth. */
function _configEntry(config, key) {
  const direct = config?.get?.(key) ?? config?.[key];
  if (direct !== undefined) return direct;
  if (!config || typeof config !== "object") return undefined;
  for (const entry of Object.values(config)) {
    const nested = entry?.children ? _configEntry(entry.children, key) : undefined;
    if (nested !== undefined) return nested;
  }
  return undefined;
}

export function localizeDndLabel(category, config, key, fallback = "") {
  const moduleKey = category && key ? `BESTIARY.Data.${category}.${key}` : "";
  if (moduleKey && hasTranslation(moduleKey)) return localize(moduleKey);
  return localizeConfigLabel(config, key, fallback);
}

/** A skill's name, with the module's own translation when dnd5e has none for this language. */
export function skillLabel(skill) {
  return localizeDndLabel("Skills", getDnd5eConfig().skills, skill, skill);
}

/** All enabled skill keys registered in `CONFIG.DND5E.skills`. */
export function getDnd5eSkillIds() {
  const skills = getDnd5eConfig().skills;
  if (!skills) return [];
  const entries = skills instanceof Map ? [...skills.entries()] : Object.entries(skills);
  return entries
    .filter(
      ([key, entry]) =>
        typeof key === "string" &&
        key.trim() !== "" &&
        entry !== null &&
        entry !== undefined &&
        entry !== false,
    )
    .map(([key]) => key);
}

// ── Research ──

/** Index fields that `readCreatureTraits` needs from a compendium record. */
export const CREATURE_TRAIT_FIELDS = Object.freeze(["system.details.cr", "system.details.type.value"]);

/** What research needs to know about a creature: an actor, or a compendium index record with CREATURE_TRAIT_FIELDS. */
export function readCreatureTraits(source) {
  return {
    name: source?.name ?? "",
    cr: source?.system?.details?.cr ?? 0,
    creatureTypeKey: source?.system?.details?.type?.value ?? "",
  };
}

/** What a chat message says about the roll in it, as far as judging a research roll goes; null without a message. */
export function readResearchRoll(message) {
  if (!message) return null;
  const skill =
    message.type === "check" && typeof message.system?.skill === "string" ? message.system.skill : "";
  return {
    authorId: message.author?.id ?? (typeof message.author === "string" ? message.author : null),
    actorId: message.speaker?.actor ?? "",
    isSkillCheck: message.type === "check" && !!skill,
    skill,
    total: Number(message.rolls?.[0]?.total),
    at: Number(message.timestamp ?? 0),
  };
}

export function formatMod(mod) {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export function formatCR(cr) {
  if (cr === 0.125) return "1/8";
  if (cr === 0.25) return "1/4";
  if (cr === 0.5) return "1/2";
  return String(cr);
}
