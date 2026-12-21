import type { StoredAnswer, StoredSession } from "@/data/db";
import { overrideVerdict, recordOutcome, updateSession } from "@/data/repositories";
import { isGoalReached, scoreAnswers, skillId } from "@/engine";
import { raisePlayerLevel } from "@/lib/playerLevel";

/**
 * A grown-up's verdict on an answer nobody could judge.
 *
 * It has to count for everything an instant verdict counts for: the points,
 * the goal and the skill. Otherwise the answers that took the most thought are
 * the ones that never pay.
 */
export async function settleAnswer(
  session: StoredSession,
  answers: readonly StoredAnswer[],
  answerId: string,
  verdict: "correct" | "incorrect",
): Promise<{ session: StoredSession; answers: StoredAnswer[] }> {
  const answer = answers.find((item) => item.id === answerId);
  if (!answer || answer.verdict !== "unsure") return { session, answers: [...answers] };

  await overrideVerdict(answerId, verdict);
  await recordOutcome(skillId(answer.question.type, session.level), {
    isCorrect: verdict === "correct",
    ms: answer.ms,
    level: session.level,
    aided: answer.usedHint,
  });

  const settled = answers.map((item) =>
    item.id === answerId ? { ...item, verdict, judgedBy: "parent" } : item,
  );

  // A round from before targets were stored was scored by other rules, and
  // re-scoring it would quietly rewrite a number the child remembers.
  if (session.goalTarget === undefined) return { session, answers: settled };

  const score = scoreAnswers(settled, session.level);
  const goalReached = isGoalReached(score, session.goalTarget);
  if (goalReached && !session.goalReached) raisePlayerLevel();

  const patch = { points: score.points, bestStreak: score.bestStreak, goalReached };
  await updateSession(session.id, patch);
  return { session: { ...session, ...patch }, answers: settled };
}
