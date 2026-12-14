import { localize } from "../foundry/foundry-runtime.js";
import { UNGROUPED_ID, UNIDENTIFIED_ID, summarizeRows } from "./creature-rows.js";

/** What a collection window shows around its rows: family groups. */

/** The family groups of a collection; a player sees only groups with creatures in them. */
export function buildFamilyGroups(section, families, creatures, isGM, tiers) {
  const groups = families.map((family) => ({
    id: family.id,
    name: family.name,
    image: family.image,
    hidden: !!family.hidden,
    isUngrouped: false,
    isSystemGroup: false,
    creatures: creatures.filter((creature) => creature.familyId === family.id),
  }));

  const ungrouped = creatures.filter((creature) => creature.familyId === UNGROUPED_ID);
  if (ungrouped.length || !families.length) {
    groups.push({
      id: UNGROUPED_ID,
      name: localize(families.length ? "BESTIARY.Families.Ungrouped" : "BESTIARY.Families.AllCreatures"),
      image: "",
      hidden: false,
      isUngrouped: true,
      isSystemGroup: true,
      creatures: ungrouped,
    });
  }
  const unidentified = creatures.filter((creature) => creature.familyId === UNIDENTIFIED_ID);
  if (unidentified.length) {
    groups.push({
      id: UNIDENTIFIED_ID,
      name: localize("BESTIARY.Families.Unidentified"),
      image: "",
      hidden: false,
      isUngrouped: true,
      isSystemGroup: true,
      creatures: unidentified,
    });
  }
  return groups
    .filter((group) => isGM || group.creatures.length)
    .map((group) => {
      const { progress } = summarizeRows(group.creatures, tiers);
      return {
        ...group,
        count: group.creatures.length,
        isEmpty: group.creatures.length === 0,
        progress: progress
          ? { ...progress, label: game.i18n.format("BESTIARY.Progress.Known", progress) }
          : null,
      };
    });
}
