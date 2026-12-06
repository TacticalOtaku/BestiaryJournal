/**
 * The motion actually played: the user's choice, capped by the OS asking for
 * reduced motion (nothing moves) and by Foundry's low-performance mode
 * (no entrances or ornamental movement).
 */

export const MOTION_LEVELS = Object.freeze(["full", "reduced", "off"]);

export function effectiveMotion(choice, { reducedMotion = false, performanceLow = false } = {}) {
  const wanted = MOTION_LEVELS.includes(choice) ? choice : "full";
  const cap = reducedMotion ? "off" : performanceLow ? "reduced" : "full";
  return MOTION_LEVELS[Math.max(MOTION_LEVELS.indexOf(wanted), MOTION_LEVELS.indexOf(cap))];
}
