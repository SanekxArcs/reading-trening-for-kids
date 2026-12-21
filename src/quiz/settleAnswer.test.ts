import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db, type StoredSession } from "@/data/db";
import { getSession, listAnswers, loadStats, saveAnswers } from "@/data/repositories";
import type { AnswerVerdict, Question } from "@/engine";
import { settleAnswer } from "./settleAnswer.ts";

const question = (id: string): Question => ({
  id,
  type: "inference",
  tier: "hard",
  sentenceIndex: 0,
  prompt: "Чому?",
  canonicalAnswer: "бо холодно",
  acceptableAnswers: ["бо холодно"],
  gradingMode: "semantic",
  rationale: "",
});

const SESSION: StoredSession = {
  id: "s1",
  textId: "t1",
  cacheKey: "c1",
  level: "developing",
  readingMs: 60_000,
  wordCount: 60,
  charCount: 300,
  speedCounts: true,
  startedAt: 1,
  finishedAt: 2,
  points: 0,
  goalTarget: 5,
};

async function played(session: StoredSession, verdicts: AnswerVerdict[]) {
  await db.sessions.put(session);
  await saveAnswers(
    verdicts.map((verdict, index) => ({
      sessionId: session.id,
      questionId: `q${index}`,
      question: question(`q${index}`),
      given: "мерзли",
      verdict,
      judgedBy: "local",
      ms: 9_000,
      usedHint: false,
    })),
  );
  return listAnswers(session.id);
}

beforeEach(async () => {
  await Promise.all([db.sessions.clear(), db.answers.clear(), db.stats.clear()]);
});

describe("settleAnswer", () => {
  it("pays the points, reaches the goal and counts for the skill", async () => {
    const answers = await played(SESSION, ["unsure"]);
    const after = await settleAnswer(SESSION, answers, answers[0]?.id ?? "", "correct");

    expect(after.answers[0]).toMatchObject({ verdict: "correct", judgedBy: "parent" });
    expect(after.session.points).toBeGreaterThan(0);
    expect(after.session.goalReached).toBe(true);
    expect(await getSession("s1")).toMatchObject({ points: after.session.points });
    expect([...(await loadStats()).values()][0]).toMatchObject({ attempts: 1, correct: 1 });
  });

  it("counts a wrong one without taking anything away", async () => {
    const answers = await played(SESSION, ["correct", "unsure"]);
    const first = await settleAnswer(SESSION, answers, answers[1]?.id ?? "", "incorrect");
    expect(first.session.points).toBeGreaterThan(0);
  });

  it("leaves an answer that already has a verdict alone", async () => {
    const answers = await played(SESSION, ["incorrect"]);
    const after = await settleAnswer(SESSION, answers, answers[0]?.id ?? "", "correct");
    expect(after.answers[0]?.verdict).toBe("incorrect");
    expect((await loadStats()).size).toBe(0);
  });

  it("does not rewrite the points of a round scored by the old rules", async () => {
    const { goalTarget: _none, ...old } = { ...SESSION, points: 40 };
    const answers = await played(old, ["unsure"]);
    const after = await settleAnswer(old, answers, answers[0]?.id ?? "", "correct");
    expect(after.session.points).toBe(40);
    expect(after.answers[0]?.verdict).toBe("correct");
  });
});
