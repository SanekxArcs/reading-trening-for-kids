import type { StoredAnswer, StoredResult, StoredSession } from "@/data/db";
import {
  getLesson,
  getResult,
  listLessons,
  queue,
  saveChildren,
  saveLesson,
  saveResult,
  updateLesson,
  updateResult,
  deleteLesson,
  type RemoteChild,
} from "@/data/family";
import { getSession, getText, listAnswers, saveImportedPack } from "@/data/repositories";
import { importedSetKey } from "@/ai/core/cacheKey";
import { countWords, type TextLang } from "@/engine";
import { activeProfileId, listProfiles, MAIN_PROFILE, type Profile } from "@/lib/profiles";
import { settleAnswer } from "@/quiz/settleAnswer";
import { PackError, readPack, type Pack, type ReadPack } from "@/share/pack";
import { childKey, deviceId, readLink, type FamilyRole } from "./link.ts";

/**
 * What the devices say to each other.
 *
 * Five things, and each has one author: the phone writes lessons and verdicts,
 * the tablet writes its children, receipts and rounds. A newer message about
 * the same thing replaces the older one, so nothing has to arrive in order or
 * only once.
 */
export type Message =
  | { kind: "lesson"; id: string; childKey: string | null; sentAt: number; pack: Pack }
  | { kind: "withdrawn"; id: string }
  | { kind: "receipt"; id: string; at: number }
  | { kind: "children"; device: string; children: RemoteChild[] }
  | {
      kind: "round";
      session: StoredSession;
      answers: StoredAnswer[];
      title: string;
      lang: TextLang;
      child: Profile;
      /** The lessons this round finished; the same text may have been sent twice. */
      lessonIds: string[];
    }
  | { kind: "verdicts"; sessionId: string; verdicts: StoredResult["verdicts"] };

const say = (itemId: string, message: Message) => queue(itemId, message);

// ─── The parent's phone ───────────────────────────────────────────────────

export async function sendLesson(input: {
  textId: string;
  childKey: string | null;
  pack: Pack;
}): Promise<void> {
  const { pack } = input;
  const id = crypto.randomUUID();
  const sentAt = Date.now();
  await saveLesson({
    id,
    textId: input.textId,
    childKey: input.childKey,
    title: pack.text.title,
    wordCount: countWords(pack.text.body),
    questionCount: pack.questions.length,
    level: pack.settings.level,
    readingMode: pack.settings.readingMode,
    answerMode: pack.settings.answerMode,
    sentAt,
    receivedAt: null,
    sessionId: null,
  });
  await say(`lesson:${id}`, { kind: "lesson", id, childKey: input.childKey, sentAt, pack });
}

/** Takes a lesson back. The text stays on the tablet; the request to read it goes. */
export async function withdrawLesson(id: string): Promise<void> {
  await deleteLesson(id);
  await say(`lesson:${id}`, { kind: "withdrawn", id });
}

export async function giveVerdict(
  sessionId: string,
  answerId: string,
  verdict: "correct" | "incorrect",
): Promise<void> {
  const result = await getResult(sessionId);
  if (!result) return;
  const verdicts = { ...result.verdicts, [answerId]: verdict };
  await updateResult(sessionId, { verdicts });
  await say(`verdicts:${sessionId}`, { kind: "verdicts", sessionId, verdicts });
}

/** The answers with this phone's own verdicts over the ones still open. */
export const judged = (result: StoredResult): StoredAnswer[] =>
  result.answers.map((answer) => {
    const verdict = result.verdicts[answer.id];
    return verdict && answer.verdict === "unsure" ? { ...answer, verdict } : answer;
  });

// ─── The child's tablet ───────────────────────────────────────────────────

export const reportChildren = () =>
  say(`children:${deviceId()}`, {
    kind: "children",
    device: deviceId(),
    children: listProfiles().map(({ id, name, avatar }) => ({ key: childKey(id), name, avatar })),
  });

/**
 * Sends a finished round to the parent, and ticks off the lesson it was for.
 *
 * Safe to call again whenever something about the round changes, and safe to
 * call on a device that is not linked: it never gets in the child's way.
 */
export async function reportRound(sessionId: string): Promise<void> {
  if (readLink()?.role !== "child") return;
  try {
    const session = await getSession(sessionId);
    const text = session && (await getText(session.textId));
    if (!session || !text || session.finishedAt === null) return;

    const profileId = session.profileId ?? MAIN_PROFILE;
    const mine = (await listLessons()).filter(
      (lesson) =>
        lesson.textId === text.id &&
        (lesson.childKey === null || lesson.childKey === childKey(profileId)),
    );
    const finished = mine.filter(
      (lesson) =>
        lesson.sessionId === session.id ||
        // Sent after the round ended, it asks for another reading.
        (lesson.sessionId === null && (lesson.receivedAt ?? 0) <= (session.finishedAt ?? 0)),
    );
    for (const lesson of finished) await updateLesson(lesson.id, { sessionId: session.id });

    const child = listProfiles().find((profile) => profile.id === profileId);
    await say(`round:${session.id}`, {
      kind: "round",
      session,
      answers: await listAnswers(session.id),
      title: text.title,
      lang: text.lang,
      child: child ?? { id: profileId, name: "", avatar: "" },
      lessonIds: finished.map((lesson) => lesson.id),
    });
  } catch (error) {
    console.error("[read-master] could not report a round", error);
  }
}

/** Lessons for the child who is reading now, newest first. */
export async function listMyLessons() {
  const key = childKey(activeProfileId());
  return (await listLessons()).filter(
    (lesson) => lesson.textId !== null && (lesson.childKey === null || lesson.childKey === key),
  );
}

// ─── Both ─────────────────────────────────────────────────────────────────

/** Takes in one message. Throws only when it could not be stored. */
export async function receive(message: Message, role: FamilyRole): Promise<void> {
  switch (message.kind) {
    case "lesson":
      return receiveLesson(message, role);

    case "withdrawn":
      return deleteLesson(message.id);

    case "receipt":
      if (role === "parent") await updateLesson(message.id, { receivedAt: message.at });
      return;

    case "children":
      if (role === "parent") await saveChildren(message.device, message.children);
      return;

    case "round": {
      if (role !== "parent") return;
      const { session, answers, title, lang, child, lessonIds } = message;
      const known = await getResult(session.id);
      await saveResult({
        id: session.id,
        finishedAt: session.finishedAt ?? Date.now(),
        title,
        lang,
        child,
        session,
        answers,
        verdicts: known?.verdicts ?? {},
        seen: known?.seen ?? false,
      });
      for (const id of lessonIds) await updateLesson(id, { sessionId: session.id });
      return;
    }

    case "verdicts": {
      if (role === "parent") {
        // From the other parent's phone, or this one's own coming round again.
        const known = await getResult(message.sessionId);
        if (known) {
          await updateResult(known.id, { verdicts: { ...message.verdicts, ...known.verdicts } });
        }
        return;
      }
      return applyVerdicts(message.sessionId, message.verdicts);
    }
  }
}

async function receiveLesson(
  message: Extract<Message, { kind: "lesson" }>,
  role: FamilyRole,
): Promise<void> {
  if (await getLesson(message.id)) return;
  if (role === "child" && message.childKey && !message.childKey.startsWith(`${deviceId()}:`)) {
    return;
  }

  // Checked like a pack from a stranger: the phone may run another version of
  // the app, and its questions have to match the text as this one splits it.
  let read: ReadPack;
  try {
    read = readPack(message.pack);
  } catch (error) {
    if (error instanceof PackError) return;
    throw error;
  }
  const { pack, summary } = read;

  let textId: string | null = null;
  if (role === "child") {
    const text = await saveImportedPack({
      cacheKey: importedSetKey({ text: pack.text.body, level: pack.settings.level }),
      ...pack.text,
      level: pack.settings.level,
      questions: pack.questions,
      producedBy: pack.producedBy,
    });
    if (!text) throw new Error("The lesson could not be stored");
    textId = text.id;
  }

  const receivedAt = role === "child" ? Date.now() : null;
  await saveLesson({
    id: message.id,
    textId,
    childKey: message.childKey,
    title: pack.text.title,
    wordCount: summary.wordCount,
    questionCount: summary.questionCount,
    level: pack.settings.level,
    readingMode: pack.settings.readingMode,
    answerMode: pack.settings.answerMode,
    sentAt: message.sentAt,
    receivedAt,
    sessionId: null,
  });
  if (receivedAt) {
    await say(`receipt:${message.id}`, { kind: "receipt", id: message.id, at: receivedAt });
  }
}

/** The parent has judged what the tablet could not: the child gets the points. */
async function applyVerdicts(sessionId: string, verdicts: StoredResult["verdicts"]): Promise<void> {
  let session = await getSession(sessionId);
  if (!session) return;
  let answers = await listAnswers(sessionId);
  let changed = false;
  for (const [answerId, verdict] of Object.entries(verdicts)) {
    if (answers.find((answer) => answer.id === answerId)?.verdict !== "unsure") continue;
    ({ session, answers } = await settleAnswer(session, answers, answerId, verdict));
    changed = true;
  }
  if (changed) await reportRound(sessionId);
}
