import { maxPoints } from "./scoring.ts";
import type { QuestionTier, ReadingSettings } from "./types.ts";

/** Each level asks for this much more of the round than the one before. */
const STEP_PERCENT = 5;

/**
 * As much of a round as a level will ever ask for.
 *
 * Below a hundred on purpose: one mistake breaks the combo, so asking for
 * everything would mean only a flawless round ever counts.
 */
export const MAX_LEVEL_PERCENT = 80;

/**
 * The share of a round a level plays to.
 *
 * Levels ask for more than the parent's setting, never less — so a parent who
 * set the goal above the ceiling keeps exactly what they set.
 */
export function goalPercentForLevel(basePercent: number, level: number): number {
  const steps = Math.max(0, Math.floor(level) - 1);
  return Math.max(basePercent, Math.min(MAX_LEVEL_PERCENT, basePercent + steps * STEP_PERCENT));
}

/**
 * The points this round is played to, or null when goals are off.
 *
 * A share of what these particular questions can give, not a fixed number. A
 * fixed one could not be reached at all on a short text, and one that grew
 * with every level ran past what any text could give by level five — a wall
 * the child had no way of seeing.
 */
export function roundTarget(
  questions: readonly { tier: QuestionTier }[],
  settings: Pick<ReadingSettings, "goalEnabled" | "goalPercent">,
  level: number,
): number | null {
  const most = maxPoints(questions);
  if (!settings.goalEnabled || most === 0) return null;
  const share = (most * goalPercentForLevel(settings.goalPercent, level)) / 100;
  // Down to a multiple of five: a number a child can read, and always reachable.
  return Math.max(5, Math.floor(share / 5) * 5);
}
