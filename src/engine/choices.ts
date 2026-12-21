import { gradeLocally } from "./grade.ts";
import { fold, normalize } from "./normalize.ts";
import { seededRng, shuffle, type Rng } from "./rng.ts";
import { isStopword } from "./stopwords.ts";
import { textHash, words } from "./textStats.ts";
import type { Question, Sentence, TextLang } from "./types.ts";

/**
 * Answering by tapping instead of typing.
 *
 * For a child who is still hunting for letters on a keyboard, typing measures
 * the keyboard. The wrong options come from the text itself or from the other
 * questions about it, so this works for every set, whoever wrote it, and never
 * costs a request.
 */

/** Wrong options next to the right one. */
export const DISTRACTORS = 3;

/** Fewer wrong options than this is a coin toss, not a question. */
const MIN_DISTRACTORS = 2;

/** Joins the pieces of an ordering answer, in storage and on screen. */
export const ORDER_SEPARATOR = " → ";

/** How many letters two words share at the end. Same ending, same kind of word. */
function sharedEnding(a: string, b: string): number {
  let count = 0;
  while (count < a.length && count < b.length && a.at(-1 - count) === b.at(-1 - count)) count++;
  return count;
}

/** Stable per question, so the options do not jump around on a re-render. */
function rngFor(question: Question): Rng {
  return seededRng(Number.parseInt(textHash(question.id + question.prompt).slice(0, 6), 36) || 1);
}

function wordCandidates(question: Question, sentences: readonly Sentence[], lang: TextLang) {
  const answer = fold(question.canonicalAnswer).toLocaleLowerCase();
  const inPrompt = new Set(words(question.prompt).map(normalize));
  const pool = new Set(
    sentences
      .flatMap((sentence) => words(sentence.text))
      .map((word) => word.toLocaleLowerCase())
      .filter((word) => word.length >= 3 && !isStopword(word, lang) && !/^\p{N}+$/u.test(word))
      .filter((word) => !inPrompt.has(normalize(word))),
  );
  const fit = (word: string) =>
    Math.min(3, sharedEnding(fold(word), answer)) * 2 - Math.abs(word.length - answer.length);
  return [...pool].toSorted((a, b) => fit(b) - fit(a));
}

/**
 * The options for one question, right answer included, or null when there are
 * not enough believable wrong ones and the child should type after all.
 */
export function choicesFor(
  question: Question,
  questions: readonly Question[],
  sentences: readonly Sentence[],
  lang: TextLang,
): string[] | null {
  if (question.items) return null;

  const others = questions
    .filter((other) => other.id !== question.id && !other.items)
    .map((other) => other.canonicalAnswer);
  const single = words(question.canonicalAnswer).length === 1;
  const candidates = single
    ? [...wordCandidates(question, sentences, lang), ...others]
    : others.toSorted(
        (a, b) =>
          Math.abs(a.length - question.canonicalAnswer.length) -
          Math.abs(b.length - question.canonicalAnswer.length),
      );

  const wrong: string[] = [];
  const taken = new Set([normalize(question.canonicalAnswer)]);
  for (const candidate of candidates) {
    if (wrong.length === DISTRACTORS) break;
    const key = normalize(candidate);
    if (key.length === 0 || taken.has(key)) continue;
    // Anything the grader would accept, or would have to ask about, is not a
    // wrong option. An open question is never refused locally, so there only a
    // clear yes rules a candidate out.
    const { verdict } = gradeLocally(question, candidate, lang);
    if (verdict === "correct") continue;
    if (verdict === "unsure" && question.gradingMode === "exact-ish") continue;
    taken.add(key);
    wrong.push(candidate);
  }

  if (wrong.length < MIN_DISTRACTORS) return null;
  return shuffle(rngFor(question), [question.canonicalAnswer, ...wrong]);
}

/** The events of an ordering question, mixed up and never already in order. */
export function shuffledItems(question: Question): string[] {
  const items = question.items ?? [];
  const mixed = shuffle(rngFor(question), items);
  const inOrder = mixed.every((item, index) => item === items[index]);
  return inOrder && mixed.length > 1 ? [...mixed.slice(1), mixed[0] as string] : mixed;
}
