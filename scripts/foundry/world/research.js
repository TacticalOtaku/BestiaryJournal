import { getTierDefinition } from "../../core/research-model.js";
import { BESTIARY_COMMANDS } from "../../core/bestiary-domain.js";
import { BestiaryCommandError, dispatchBestiaryCommand, hasActiveAuthority } from "../bestiary-store.js";
import { getWorldMaxResearchTier, getWorldResearchTiers, translateTierText } from "../creature-display.js";
import { localize } from "../foundry-runtime.js";
import { skillLabel } from "../../integrations/dnd5e.js";
import { researchSkillOptions } from "../research-skills.js";

const MODULE_ID = "bestiary-journal";

export { researchSkillOptions, skillLabel };

export function isResearchRollEnabled() {
  return game.settings.get(MODULE_ID, "researchRollEnabled") !== false;
}

/** Characters `user` may roll with. */
export function researchActors(user = game.user) {
  const owned =
    game.actors?.filter?.((actor) => actor.type === "character" && actor.testUserPermission(user, "OWNER")) ??
    [];
  const assigned = user?.character;
  if (assigned && !owned.some((actor) => actor.id === assigned.id)) owned.unshift(assigned);
  return owned;
}

/**
 * Rolls the identification check through the system and hands the resulting
 * chat message to the authoritative GM, who verifies it and decides the
 * outcome. The client never claims success on its own.
 *
 * @returns {Promise<boolean>} whether a roll was submitted
 */
export async function runResearchCheck({ uuid, actor, skill, event }) {
  if (!actor) {
    ui.notifications.warn(localize("BESTIARY.Research.NoActor"));
    return false;
  }
  // Without a GM to verify it the roll would be wasted, so do not ask for one.
  if (!hasActiveAuthority()) throw new BestiaryCommandError("BESTIARY.NoActiveGm");

  const rolls = await actor.rollSkill(
    { skill, event },
    {},
    {
      data: { flags: { [MODULE_ID]: { research: { uuid } } } },
    },
  );
  const message = rolls?.[0]?.parent;
  if (!rolls?.length) return false; // The player closed the roll dialog.
  if (!message?.id) {
    ui.notifications.warn(localize("BESTIARY.Research.RollFailed"));
    return false;
  }

  await dispatchBestiaryCommand({
    type: BESTIARY_COMMANDS.RECORD_RESEARCH,
    uuid,
    messageId: message.id,
  });
  return true;
}

export function describeTier(tier, tiers = getWorldResearchTiers()) {
  const definition = getTierDefinition(tier, tiers);
  return {
    ...definition,
    color: definition.color ?? definition.key,
    label: translateTierText(definition.label),
    hint: translateTierText(definition.hint),
  };
}

export function nextTierLabel(tier) {
  const maxTier = getWorldMaxResearchTier();
  return describeTier(Math.min(Number(tier) + 1, maxTier)).label;
}
