import { FLUENT_MS } from "./mastery.ts";
import type { AnswerVerdict } from "./reading.ts";
import type { ChildLevel, QuestionTier } from "./types.ts";

export interface ScoreState {
  /** Running total. Only ever goes up; see `applyAttempt`. */
  points: number;
  goodStreak: number;
  bestStreak: number;
  correct: number;
  wrong: number;
}

export const INITIAL_SCORE: ScoreState = {
  points: 0,
  goodStreak: 0,
  bestStreak: 0,
  correct: 0,
  wrong: 0,
};

/**
 * A harder question is worth more. Unlike the math app, difficulty here is a
 * property of the question rather than of the input method: recalling a stated
 * fact and working out why someone did something are not the same job, even
 * when both are typed into the same box.
 */
export const BASE_POINTS: Record<QuestionTier, number> = {
  easy: 5,
  medium: 10,
  hard: 20,
};

/**
 * Checked high-to-low; the first tier the streak reaches wins.
 *
 * Tiers are reached far sooner than in the math app, and that is deliberate: a
 * maths round is fifty questions long, a reading round is five to twelve. A
 * combo that needs thirty correct answers would never once fire.
 */
const COMBO_TIERS = [
  { from: 12, multiplier: 4 },
  { from: 7, multiplier: 3 },
  { from: 3, multiplier: 2 },
  { from: 0, multiplier: 1 },
] as const;

const FAST_FACTOR = 1.25;

export function comboMultiplier(goodStreak: number): number {
  for (const tier of COMBO_TIERS) {
    if (goodStreak >= tier.from) return tier.multiplier;
  }
  return 1;
}

/** Streak length that unlocks the next multiplier, or null at the cap. */
export function nextTierAt(goodStreak: number): number | null {
  const ascending = COMBO_TIERS.toReversed();
  for (const tier of ascending) {
    if (goodStreak < tier.from) return tier.from;
  }
  return null;
}

export interface AttemptInput {
  isCorrect: boolean;
  tier: QuestionTier;
  /** The child asked to see the sentence the answer came from. */
  usedHint: boolean;
  /** Answered quickly for their level. See mastery.FLUENT_MS. */
  fast: boolean;
}

export interface AttemptResult {
  state: ScoreState;
  /** Points earned, already rounded. Never negative. */
  delta: number;
  /** Multiplier that was applied (1 for a wrong answer). */
  multiplier: number;
  /** The multiplier just went up — the moment worth celebrating. */
  tierUp: boolean;
}

/**
 * The single place where a score changes. Pure: same input, same output, no
 * clock, no storage, no DOM.
 *
 * A mistake ends the combo and costs nothing else. Points used to be taken
 * away for it, hidden behind a floor of zero — so a child who missed two and
 * then got one right watched their total barely move, and learned that being
 * right does not count.
 */
export function applyAttempt(state: ScoreState, input: AttemptInput): AttemptResult {
  if (!input.isCorrect) {
    return {
      state: { ...state, goodStreak: 0, wrong: state.wrong + 1 },
      delta: 0,
      multiplier: 1,
      tierUp: false,
    };
  }

  /**
   * Being shown the sentence scores nothing and ends the run, but still counts
   * as correct. A child who is stuck should reach for the hint rather than
   * guess — the hint is how they learn where the answer lives in a text, which
   * is the skill being taught.
   */
  if (input.usedHint) {
    return {
      state: { ...state, goodStreak: 0, correct: state.correct + 1 },
      delta: 0,
      multiplier: 1,
      tierUp: false,
    };
  }

  const goodStreak = state.goodStreak + 1;
  const multiplier = comboMultiplier(goodStreak);
  const delta = Math.round(BASE_POINTS[input.tier] * multiplier * (input.fast ? FAST_FACTOR : 1));

  return {
    state: {
      points: state.points + delta,
      goodStreak,
      bestStreak: Math.max(state.bestStreak, goodStreak),
      correct: state.correct + 1,
      wrong: state.wrong,
    },
    delta,
    multiplier,
    tierUp: multiplier > comboMultiplier(state.goodStreak),
  };
}

export interface ScorableAnswer {
  verdict: AnswerVerdict;
  question: { tier: QuestionTier };
  usedHint: boolean;
  ms: number;
}

/**
 * A whole round, scored from its verdicts.
 *
 * The total climbing on screen can only count what was settled on the spot.
 * The hardest answers are settled later, by the model or by a grown-up, and
 * those are worth the most — so the round is scored again once they are in.
 *
 * An answer nobody has judged is skipped: neither points nor a broken combo.
 * A partly right one earns half and leaves the combo where it was.
 */
export function scoreAnswers(answers: readonly ScorableAnswer[], level: ChildLevel): ScoreState {
  let state = INITIAL_SCORE;
  for (const answer of answers) {
    if (answer.verdict === "unsure") continue;
    if (answer.verdict === "partial") {
      const half = answer.usedHint ? 0 : Math.round(BASE_POINTS[answer.question.tier] / 2);
      state = { ...state, points: state.points + half };
      continue;
    }
    state = applyAttempt(state, {
      isCorrect: answer.verdict === "correct",
      tier: answer.question.tier,
      usedHint: answer.usedHint,
      fast: answer.ms < FLUENT_MS[level],
    }).state;
  }
  return state;
}

/** Every question right, none of them rushed and none of them hinted. */
export function maxPoints(questions: readonly { tier: QuestionTier }[]): number {
  return questions.reduce(
    (state, question) =>
      applyAttempt(state, { isCorrect: true, tier: question.tier, usedHint: false, fast: false })
        .state,
    INITIAL_SCORE,
  ).points;
}

/** Null when there is no goal to reach. */
export function isGoalReached(state: ScoreState, target: number | null): boolean {
  return target !== null && state.points >= target;
}
