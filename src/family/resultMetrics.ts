import type { StoredResult } from "@/data/db";
import { sessionMetrics } from "@/engine";
import { judged } from "./messages.ts";

/** The same numbers the child's own result screen works out. */
export function resultMetrics(result: StoredResult) {
  const answers = judged(result);
  return sessionMetrics({
    wordCount: result.session.wordCount,
    charCount: result.session.charCount,
    readingMs: result.session.readingMs,
    verdicts: answers.map((answer) => answer.verdict),
    answerMs: answers.map((answer) => answer.ms),
  });
}
