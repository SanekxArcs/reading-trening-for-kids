import { describe, expect, it } from "vitest";
import {
  applyAttempt,
  comboMultiplier,
  INITIAL_SCORE,
  isGoalReached,
  nextTierAt,
  scoreAnswers,
  type AnswerVerdict,
  type AttemptInput,
  type ScoreState,
} from "./index.ts";

const correct: AttemptInput = {
  isCorrect: true,
  tier: "medium",
  usedHint: false,
  fast: false,
};

const wrong: AttemptInput = { ...correct, isCorrect: false };

function run(inputs: readonly AttemptInput[], from: ScoreState = INITIAL_SCORE): ScoreState {
  return inputs.reduce((state, input) => applyAttempt(state, input).state, from);
}

describe("comboMultiplier", () => {
  it("starts at 1 and climbs within a short round", () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(2)).toBe(1);
    expect(comboMultiplier(3)).toBe(2);
    expect(comboMultiplier(7)).toBe(3);
    expect(comboMultiplier(12)).toBe(4);
  });

  it("reaches its top tier inside a realistic reading round", () => {
    // The whole reason the tiers were re-cut from the math app: a set is five
    // to twelve questions, so a tier the child can never reach is dead code.
    expect(comboMultiplier(12)).toBeGreaterThan(comboMultiplier(11));
  });

  it("reports the next tier, and null at the cap", () => {
    expect(nextTierAt(0)).toBe(3);
    expect(nextTierAt(3)).toBe(7);
    expect(nextTierAt(12)).toBeNull();
  });
});

describe("applyAttempt", () => {
  it("scores by tier", () => {
    expect(applyAttempt(INITIAL_SCORE, { ...correct, tier: "easy" }).delta).toBe(5);
    expect(applyAttempt(INITIAL_SCORE, { ...correct, tier: "medium" }).delta).toBe(10);
    expect(applyAttempt(INITIAL_SCORE, { ...correct, tier: "hard" }).delta).toBe(20);
  });

  it("pays a bonus for a fast answer", () => {
    const plain = applyAttempt(INITIAL_SCORE, correct).delta;
    const quick = applyAttempt(INITIAL_SCORE, { ...correct, fast: true }).delta;
    expect(quick).toBeGreaterThan(plain);
  });

  it("gives a hinted answer no points and ends the combo, but still counts it", () => {
    const state = run([correct, correct, correct]);
    expect(state.goodStreak).toBe(3);

    const hinted = applyAttempt(state, { ...correct, usedHint: true });
    expect(hinted.delta).toBe(0);
    expect(hinted.state.goodStreak).toBe(0);
    expect(hinted.state.correct).toBe(state.correct + 1);
  });

  it("ends the combo on a single mistake", () => {
    const state = run([correct, correct, correct, correct, wrong]);
    expect(state.goodStreak).toBe(0);
    expect(state.bestStreak).toBe(4);
  });

  it("never takes points away for a mistake", () => {
    const before = run([correct, correct]);
    const missed = applyAttempt(before, wrong);
    expect(missed.delta).toBe(0);
    expect(missed.state.points).toBe(before.points);
    // And the next right answer is worth what it always was.
    expect(run([wrong, wrong, wrong, correct]).points).toBe(run([correct]).points);
  });

  it("flags the moment the multiplier goes up", () => {
    const before = run([correct, correct]);
    expect(applyAttempt(before, correct).tierUp).toBe(true);
    expect(applyAttempt(INITIAL_SCORE, correct).tierUp).toBe(false);
  });
});

const answer = (verdict: AnswerVerdict) => ({
  verdict,
  question: { tier: "hard" as const },
  usedHint: false,
  ms: 60_000,
});

describe("scoreAnswers", () => {
  it("pays for an answer that was settled after the round", () => {
    expect(scoreAnswers([answer("unsure")], "developing").points).toBe(0);
    expect(scoreAnswers([answer("correct")], "developing").points).toBe(20);
  });

  it("does not let an unjudged answer break the combo", () => {
    const round = (["correct", "correct", "unsure", "correct"] as const).map(answer);
    expect(scoreAnswers(round, "developing").bestStreak).toBe(3);
  });

  it("gives half for a partly right answer", () => {
    expect(scoreAnswers([answer("partial")], "developing").points).toBe(10);
  });
});

describe("isGoalReached", () => {
  it("compares the points with the target", () => {
    expect(isGoalReached({ ...INITIAL_SCORE, points: 10 }, 10)).toBe(true);
    expect(isGoalReached({ ...INITIAL_SCORE, points: 9 }, 10)).toBe(false);
  });

  it("is never reached when there is no goal", () => {
    expect(isGoalReached({ ...INITIAL_SCORE, points: 9999 }, null)).toBe(false);
  });
});
