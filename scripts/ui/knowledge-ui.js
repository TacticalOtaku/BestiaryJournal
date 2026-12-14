import { MIN_RESEARCH_TIER, clampKnownTier, maxResearchTier } from "../core/research-model.js";
import { BESTIARY_COMMANDS, getUserTier } from "../core/bestiary-domain.js";
import { runCommand } from "../foundry/command-feedback.js";
import {
  getWorldMaxResearchTier,
  getWorldResearchTiers,
  translateTierText,
} from "../foundry/creature-display.js";
import { formatTimestamp, getPlayerUsers, localize } from "../foundry/foundry-runtime.js";
import { describeTier } from "../foundry/world/research.js";
import { sharingBlockKey } from "../foundry/sharing-window.js";
import { promptShareDialog } from "./editors/share-dialog.js";

const SOURCE_LABELS = {
  gm: "BESTIARY.Knowledge.SourceGm",
  roll: "BESTIARY.Knowledge.SourceRoll",
  share: "BESTIARY.Knowledge.SourceShare",
  encounter: "BESTIARY.Knowledge.SourceEncounter",
};

/** One row per player for the GM assignment board. */
export function buildKnowledgeRoster(
  knowledge,
  uuid,
  { tiers = getWorldResearchTiers(), players = getPlayerUsers() } = {},
) {
  const maxTier = maxResearchTier(tiers);
  return players.map((user) => {
    const record = knowledge?.users?.[user.id]?.[uuid] ?? null;
    const tier = clampKnownTier(record?.tier, MIN_RESEARCH_TIER, maxTier);
    const definition = describeTier(tier, tiers);
    return {
      ...user,
      tier,
      tierLabel: definition.label,
      tierKey: definition.key,
      tierColor: definition.color,
      tierIcon: definition.icon,
      sourceLabel: record?.source ? localize(SOURCE_LABELS[record.source] ?? SOURCE_LABELS.gm) : "",
      updatedLabel: record?.updatedAt ? formatTimestamp(record.updatedAt) : "",
      blocked: !!record?.blocked,
      attempts: record?.attempts ?? 0,
      lastRollLabel: record?.lastRoll
        ? game.i18n.format("BESTIARY.Knowledge.LastRoll", {
            total: record.lastRoll.total,
            dc: record.lastRoll.dc,
          })
        : "",
      tierOptions: tiers.map((choice) => ({
        value: choice.value,
        label: translateTierText(choice.label),
        selected: choice.value === tier,
      })),
    };
  });
}

/**
 * GM badge: how much of the party knows this creature. With no players in the
 * world there is nothing to report, so the badge is dropped entirely.
 */
export function buildPartyBadge(knowledge, uuid, players, maxTier = getWorldMaxResearchTier()) {
  if (!players.length) return null;
  const tiers = players.map((user) => getUserTier(knowledge, user.id, uuid, maxTier));
  const known = tiers.filter((tier) => tier > MIN_RESEARCH_TIER).length;
  const mastered = tiers.filter((tier) => tier >= maxTier).length;
  return {
    label: `${known}/${players.length}`,
    key: known === 0 ? "none" : mastered === players.length ? "mastered" : "partial",
    icon: known === 0 ? "fa-user-slash" : "fa-users",
    tooltip: game.i18n.format("BESTIARY.Knowledge.PartyBadge", { known, total: players.length }),
  };
}

export function setKnowledgeTier(uuid, userIds, tier) {
  return runCommand({
    type: BESTIARY_COMMANDS.SET_KNOWLEDGE,
    uuids: Array.isArray(uuid) ? uuid : [uuid],
    userIds: Array.isArray(userIds) ? userIds : [userIds],
    tier: clampKnownTier(tier, MIN_RESEARCH_TIER, getWorldMaxResearchTier()),
    source: "gm",
    grantedBy: game.user.id,
  });
}

export function resetKnowledge(uuid, userIds = []) {
  return runCommand({
    type: BESTIARY_COMMANDS.RESET_KNOWLEDGE,
    uuids: Array.isArray(uuid) ? uuid : [uuid],
    userIds,
  });
}

export function isSharingEnabled() {
  return game.settings.get("bestiary-journal", "allowPlayerSharing") !== false;
}

/**
 * Player-facing sharing: pick who receives the entry and at which tier.
 * The authoritative GM caps the result at the sender's own tier anyway, the
 * dialog just avoids offering impossible choices.
 */
export async function openShareDialog({ uuid, creatureName, knowledge }) {
  // The authority checks this again; asking first spares a dialog that cannot succeed.
  const blocked = sharingBlockKey();
  if (blocked) {
    ui.notifications.warn(localize(blocked));
    return false;
  }
  const researchTiers = getWorldResearchTiers();
  const maxTier = maxResearchTier(researchTiers);
  const senderTier = getUserTier(knowledge, game.user.id, uuid, maxTier);
  if (senderTier <= MIN_RESEARCH_TIER) {
    ui.notifications.warn(localize("BESTIARY.Share.NothingToShare"));
    return false;
  }

  const recipients = getPlayerUsers().filter((user) => user.id !== game.user.id);
  if (!recipients.length) {
    ui.notifications.info(localize("BESTIARY.Share.NoRecipients"));
    return false;
  }

  const tierOptions = researchTiers
    .filter((choice) => choice.value > MIN_RESEARCH_TIER && choice.value <= senderTier)
    .map((choice) => ({
      value: choice.value,
      label: translateTierText(choice.label),
      icon: choice.icon,
      color: choice.color,
    }));

  const recipientRows = recipients.map((user) => {
    const tier = getUserTier(knowledge, user.id, uuid, maxTier);
    const definition = describeTier(tier, researchTiers);
    return {
      id: user.id,
      name: user.name,
      avatar: user.avatar,
      color: user.color,
      tier,
      tierLabel: definition.label,
      tierIcon: definition.icon,
      tierColor: definition.color,
    };
  });

  const result = await promptShareDialog({
    creatureName,
    senderTier,
    recipients: recipientRows,
    tierOptions,
  });

  if (!result || !result.userIds?.length) return false;

  const outcome = await runCommand(
    {
      type: BESTIARY_COMMANDS.SHARE_KNOWLEDGE,
      uuid,
      toUserIds: result.userIds,
      tier: Math.min(result.tier, senderTier, maxTier),
    },
    { unchanged: "BESTIARY.Share.NothingChanged" },
  );
  if (!outcome?.changed) return false;
  ui.notifications.info(game.i18n.format("BESTIARY.Share.Done", { count: result.userIds.length }));
  return true;
}
