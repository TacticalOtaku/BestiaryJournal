import { compareText } from "../core/display-names.js";
import { formatCR, formatDistanceUnit } from "../integrations/dnd5e.js";
import { getWorldResearchTiers, knowledgeLensFor } from "../foundry/creature-display.js";
import { describeTier } from "../foundry/world/research.js";
import { buildImageView, buildThumbView, SILHOUETTE_PLACEHOLDER } from "../core/image-framing.js";
import { getEntryContexts, selectEntryContext } from "../core/bestiary-domain.js";
import {
  getBestiaryData,
  getBestiaryKnowledge,
  resolveBestiaryCreatureUuid,
} from "../foundry/bestiary-store.js";
import { localize, resolveUuid } from "../foundry/foundry-runtime.js";

/**
 * View model for a creature tile, row or quick preview, already cut down to
 * what the viewer's tier reveals. Nothing hidden is put into the context —
 * not even into data attributes used for search, sort or filters — so the
 * library and collection views cannot leak what the full card keeps back.
 */
export function buildCreatureCard({ uuid, entry, creature, lens, searchExtra = [] }) {
  const source = creature ?? missingCreature(entry);
  const { show } = lens;
  // A deleted actor has a name and art left in its entry, but no statistics to show.
  const showStat = (key) => !!creature && show(key);

  const knowsName = show("name");
  const knowsType = show("type");
  const knowsCr = showStat("cr");
  const name = knowsName ? source.name : localize("BESTIARY.Tier.UnknownName");
  const typeLabel = knowsType
    ? [source.size, source.creatureType].filter(Boolean).join(" · ")
    : localize("BESTIARY.Tier.UnknownType");
  const silhouette = !show("portrait");

  return {
    uuid,
    name,
    knowsName,
    sortName: knowsName ? source.name : "",
    typeLabel,
    typeKey: knowsType ? (source.creatureTypeKey ?? "") : "",
    typeName: knowsType ? (source.creatureType ?? "") : "",
    size: knowsType ? (source.size ?? "") : "",
    knowsCr,
    cr: knowsCr ? Number(source.cr ?? 0) : "",
    crFormatted: knowsCr ? formatCR(source.cr) : "",
    showAc: showStat("ac"),
    ac: showStat("ac") ? (source.ac?.value ?? "") : "",
    showHp: showStat("hp"),
    hp: showStat("hp") ? { value: source.hp?.value ?? 0, max: source.hp?.max ?? 0 } : null,
    speedLabel: showStat("speed") ? formatSpeed(source) : "",
    image: buildImageView(entry, source, { silhouette }),
    thumb: buildThumbView(entry, source, { silhouette }),
    searchText: [
      knowsName ? source.name : "",
      knowsType ? source.creatureType : "",
      knowsType ? source.size : "",
      ...searchExtra,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase(),
    isMissing: !creature,
  };
}

/** Entries whose actor was deleted still render, so the GM can clean up. */
function missingCreature(entry) {
  const thumb = entry?.thumb || "icons/svg/mystery-man.svg";
  return {
    uuid: entry?.uuid ?? "",
    name: entry?.label || localize("BESTIARY.MissingActor"),
    img: thumb,
    prototypeToken: thumb,
    cr: 0,
    creatureType: "",
    creatureTypeKey: "",
    size: "",
    speeds: {},
    hp: { value: 0, max: 0 },
    ac: { value: 0 },
  };
}

/** One `{ label, value }` per movement mode, in the creature's own unit. */
export function speedEntries(creature) {
  const unit = formatDistanceUnit(creature.speedUnits);
  return Object.entries(creature.speeds ?? {}).map(([key, value]) => ({
    label: localize(`BESTIARY.Speed${key.charAt(0).toUpperCase()}${key.slice(1)}`),
    value: `${value} ${unit}`,
  }));
}

function formatSpeed(creature) {
  return speedEntries(creature)
    .map(({ label, value }) => `${label}: ${value}`)
    .join(" · ");
}

/** Known names alphabetically, creatures the viewer cannot name last. */
export function sortByKnownName(cards) {
  return cards.toSorted((a, b) => !a.sortName - !b.sortName || compareText(a.sortName, b.sortName));
}

function resolveCachedActor(uuid, resolvedActors) {
  if (!resolvedActors) return resolveUuid(uuid);
  if (!resolvedActors.has(uuid)) resolvedActors.set(uuid, resolveUuid(uuid));
  return resolvedActors.get(uuid);
}

/**
 * Renders a `.bestiary-chat-card` element for a specific viewer (`game.user` by
 * default), so every player in chat sees their own knowledge tier, name reveal,
 * and portrait/silhouette instead of a single shared snapshot.
 */
export async function hydrateBestiaryChatCard(
  card,
  {
    uuid,
    sectionId = null,
    viewer = game.user,
    data: sharedData = null,
    knowledge: sharedKnowledge = null,
    tiers: sharedTiers = null,
    worldTiers: sharedWorldTiers = null,
    players: sharedPlayers = null,
    resolvedActors = null,
  } = {},
) {
  if (!card || !uuid) return;
  const data = sharedData ?? getBestiaryData();
  const effectiveUuid = resolveBestiaryCreatureUuid(uuid, data) ?? uuid;
  const context = selectEntryContext(data, effectiveUuid, viewer, sectionId);
  const tiers = sharedTiers ?? getWorldResearchTiers();
  const lens = knowledgeLensFor(
    { data, knowledge: sharedKnowledge ?? getBestiaryKnowledge() },
    viewer,
    effectiveUuid,
    {
      tiers,
      ...(sharedWorldTiers ? { worldTiers: sharedWorldTiers } : {}),
      ...(sharedPlayers ? { players: sharedPlayers } : {}),
    },
  );
  const { tier, knowsName } = lens;
  const knowsPortrait = lens.show("portrait");

  const actor = await resolveCachedActor(effectiveUuid, resolvedActors);
  const source = actor ?? (context?.entry ? missingCreature(context.entry) : null);
  const displayName = knowsName
    ? (source?.name ?? context?.entry?.label ?? localize("BESTIARY.Tier.UnknownName"))
    : localize("BESTIARY.Tier.UnknownName");

  const posted = tiers[tier] ? describeTier(tier, tiers) : null;
  if (posted) {
    card.dataset.tier = posted.key;
    card.dataset.tierColor = posted.color;
  } else {
    delete card.dataset.tier;
    delete card.dataset.tierColor;
  }

  const portrait = card.querySelector(".bestiary-chat-img");
  if (portrait) {
    if (knowsPortrait && source) {
      const imageView = buildImageView(context?.entry, source);
      portrait.src = imageView.src || SILHOUETTE_PLACEHOLDER;
      portrait.setAttribute("style", imageView.imageStyle);
      portrait.classList.remove("is-silhouette");
    } else {
      portrait.src = SILHOUETTE_PLACEHOLDER;
      portrait.removeAttribute("style");
      portrait.classList.add("is-silhouette");
    }
    portrait.alt = displayName;
  }

  const meta = card.querySelector(".bestiary-chat-meta");
  if (meta) {
    let tierBadge = meta.querySelector(".bestiary-chat-tier");
    if (posted?.label) {
      if (!tierBadge) {
        tierBadge = document.createElement("span");
        tierBadge.className = "bestiary-chat-tier";
        meta.appendChild(tierBadge);
      }
      tierBadge.textContent = posted.label;
    } else {
      tierBadge?.remove();
    }
  }

  const nameEl = card.querySelector(".bestiary-chat-name");
  if (nameEl) nameEl.textContent = displayName;

  const link = card.querySelector("a.bestiary-creature-link");
  if (link) link.dataset.bestiaryCreatureUuid = effectiveUuid;
}

/**
 * Posts a spoiler-safe placeholder chat card whose actual portrait, name, and
 * tier badge are hydrated dynamically per viewer on `renderChatMessageHTML`.
 */
export async function postCreatureToChat({ uuid, sectionId = null } = {}) {
  const data = getBestiaryData();
  const bestiaryUuid = resolveBestiaryCreatureUuid(uuid, data);
  const actor = await resolveUuid(bestiaryUuid ?? uuid);
  if (!actor) return;
  const resolvedUuid = bestiaryUuid ?? actor.uuid;
  const resolvedSectionId = sectionId ?? getEntryContexts(data, resolvedUuid)[0]?.section.id ?? null;
  const fallbackName = localize("BESTIARY.Tier.UnknownName");

  const card = document.createElement("div");
  card.className = "bestiary-chat-card";
  card.dataset.bestiaryCreatureUuid = resolvedUuid;
  if (resolvedSectionId) card.dataset.bestiarySectionId = resolvedSectionId;

  const portraitWrap = document.createElement("div");
  portraitWrap.className = "bestiary-chat-portrait";
  const portrait = document.createElement("img");
  portrait.className = "bestiary-chat-img is-silhouette";
  portrait.src = SILHOUETTE_PLACEHOLDER;
  portrait.alt = fallbackName;
  // Keeps the card small once the module (and its CSS) is disabled.
  portrait.width = portrait.height = 56;
  portraitWrap.appendChild(portrait);

  const body = document.createElement("div");
  body.className = "bestiary-chat-body";

  const meta = document.createElement("div");
  meta.className = "bestiary-chat-meta";
  const kicker = document.createElement("span");
  kicker.className = "bestiary-chat-kicker";
  kicker.textContent = localize("BESTIARY.Title");
  meta.appendChild(kicker);

  const name = document.createElement("strong");
  name.className = "bestiary-chat-name";
  name.textContent = fallbackName;

  const action = document.createElement("div");
  action.className = "bestiary-chat-actions";
  const link = document.createElement("a");
  link.href = "#";
  link.className = "bestiary-creature-link";
  link.dataset.bestiaryCreatureUuid = resolvedUuid;
  const icon = document.createElement("i");
  icon.className = "fa-solid fa-book-open";
  icon.setAttribute("aria-hidden", "true");
  const linkLabel = document.createElement("span");
  linkLabel.textContent = localize("BESTIARY.OpenBestiaryCard");
  link.append(icon, linkLabel);

  action.appendChild(link);
  body.append(meta, name, action);
  card.append(portraitWrap, body);

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ user: game.user }),
    content: card.outerHTML,
    flags: { "bestiary-journal": { creatureUuid: resolvedUuid, sectionId: resolvedSectionId } },
  });
}
