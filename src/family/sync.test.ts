// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/data/db";
import {
  getResult,
  listChildren,
  listLessons,
  listResults,
  queue,
  readOutbox,
} from "@/data/family";
import {
  finishSession,
  getSession,
  listAnswers,
  listTexts,
  loadStats,
  saveAnswers,
  saveText,
  startSession,
} from "@/data/repositories";
import type { AnswerVerdict, Question } from "@/engine";
import { readPlayerLevel } from "@/lib/playerLevel";
import { addProfile, switchProfile } from "@/lib/profiles";
import type { Pack } from "@/share/pack";
import { deriveKeys, newFamilyCode, type FamilyKeys } from "./code.ts";
import { childKey, deviceId, readLink, writeLink, type FamilyRole } from "./link.ts";
import {
  giveVerdict,
  judged,
  listMyLessons,
  reportChildren,
  reportRound,
  sendLesson,
  withdrawLesson,
} from "./messages.ts";
import { createFamily, eraseFamily, joinFamily, pullAll, pushAll } from "./sync.ts";
import type { Transport } from "./transport.ts";

/** What convex/family.ts does, in memory. */
function fakeServer() {
  const families = new Map<string, { rev: number; boxes: Map<string, [number, ArrayBuffer]> }>();
  const server: Transport = {
    create: async (token) => families.set(token, { rev: 0, boxes: new Map() }),
    watch: (token, onHead) => {
      onHead(families.get(token)?.rev ?? null);
      return () => {};
    },
    pull: async (token, after) =>
      [...(families.get(token)?.boxes ?? [])]
        .map(([itemId, [rev, sealed]]) => ({ itemId, rev, sealed }))
        .filter((box) => box.rev > after)
        .toSorted((a, b) => a.rev - b.rev)
        .slice(0, 2),
    put: async (token, itemId, sealed) => {
      const family = families.get(token);
      if (!family) return false;
      family.boxes.set(itemId, [++family.rev, sealed]);
      return true;
    },
    erase: async (token) => {
      families.delete(token);
      return true;
    },
  };
  return { server, families };
}

const BODY = "The fox ran home. It was cold and dark.";

const question = (id: string): Question => ({
  id,
  type: "literal",
  tier: "easy",
  sentenceIndex: 0,
  prompt: "Who ran home?",
  canonicalAnswer: "fox",
  acceptableAnswers: ["fox"],
  gradingMode: "exact-ish",
  rationale: "",
});

const pack = (patch: Partial<Pack["settings"]> = {}): Pack => ({
  kind: "chytayko.pack",
  v: 1,
  text: { title: "Fox", body: BODY, lang: "en" },
  questions: [question("q1")],
  settings: {
    level: "beginner",
    maxQuestions: 5,
    readingMode: "silent",
    answerMode: "choice",
    ...patch,
  },
  producedBy: "gemini:test",
  createdAt: 1,
});

let keys: FamilyKeys;
let code: string;
let fake: ReturnType<typeof fakeServer>;

/**
 * One browser plays both devices in turn: everything stored is put aside for
 * one and brought back for the other.
 */
type Disk = { tables: Record<string, unknown[]>; local: Record<string, string> };
const disks = new Map<FamilyRole, Disk>();
let current: FamilyRole | null = null;

async function become(role: FamilyRole) {
  if (current) {
    const tables: Disk["tables"] = {};
    for (const table of db.tables) tables[table.name] = await table.toArray();
    disks.set(current, { tables, local: { ...localStorage } });
  }
  localStorage.clear();
  const disk = disks.get(role);
  for (const table of db.tables) {
    await table.clear();
    await table.bulkPut(disk?.tables[table.name] ?? []);
  }
  for (const [key, value] of Object.entries(disk?.local ?? {})) localStorage.setItem(key, value);
  current = role;
  writeLink({ code, role });
}

async function sync() {
  const role = readLink()?.role ?? "parent";
  await pushAll(fake.server, keys);
  await pullAll(fake.server, keys, role);
  await pushAll(fake.server, keys);
}

async function play(verdict: AnswerVerdict) {
  const text = (await listTexts())[0]!;
  const session = (await startSession({
    textId: text.id,
    cacheKey: "k",
    level: "beginner",
    readingMs: 12_000,
    wordCount: text.wordCount,
    charCount: 30,
    speedCounts: true,
  }))!;
  await saveAnswers([
    {
      sessionId: session.id,
      questionId: "q1",
      question: question("q1"),
      given: "foxy",
      verdict,
      judgedBy: "local",
      ms: 4_000,
      usedHint: false,
      sentence: "The fox ran home.",
    },
  ]);
  await finishSession(session.id, { points: 0, goalReached: false, goalTarget: 5 });
  await reportRound(session.id);
  return session.id;
}

async function give(child: string | null = null, sent = pack()) {
  const text = (await saveText({ title: "Fox", body: BODY, lang: "en" }))!;
  await sendLesson({ textId: text.id, childKey: child, pack: sent });
}

beforeEach(async () => {
  disks.clear();
  current = null;
  localStorage.clear();
  for (const table of db.tables) await table.clear();
  code = newFamilyCode();
  keys = await deriveKeys(code);
  fake = fakeServer();
  await fake.server.create(keys.token);
});

describe("a lesson from the phone to the tablet and back", () => {
  it("arrives, is read, and comes back with its answers", async () => {
    await become("parent");
    await give();
    await sync();
    expect(await readOutbox()).toEqual([]);

    await become("child");
    await sync();
    const [lesson] = await listMyLessons();
    expect(lesson).toMatchObject({ title: "Fox", level: "beginner", answerMode: "choice" });
    expect((await db.questionSets.toArray())[0]).toMatchObject({ approved: true });

    await become("parent");
    await sync();
    expect((await listLessons())[0]?.receivedAt).not.toBeNull();

    await become("child");
    const sessionId = await play("correct");
    expect((await listMyLessons())[0]?.sessionId).toBe(sessionId);
    await sync();

    await become("parent");
    await sync();
    expect(await listResults()).toMatchObject([
      { id: sessionId, title: "Fox", seen: false, answers: [{ given: "foxy" }] },
    ]);
    expect((await listLessons())[0]?.sessionId).toBe(sessionId);
  });

  it("pays the child who read it once the parent has judged the answer", async () => {
    await become("parent");
    await give();
    await sync();

    await become("child");
    await sync();
    const sessionId = await play("unsure");
    await sync();
    const sibling = addProfile();
    switchProfile(sibling.id);

    await become("parent");
    await sync();
    const answerId = (await getResult(sessionId))!.answers[0]!.id;
    await giveVerdict(sessionId, answerId, "correct");
    expect(judged((await getResult(sessionId))!)[0]?.verdict).toBe("correct");
    await sync();

    await become("child");
    await sync();
    expect((await listAnswers(sessionId))[0]).toMatchObject({
      verdict: "correct",
      judgedBy: "parent",
    });
    expect((await getSession(sessionId))?.points).toBeGreaterThan(0);
    // The sibling has the tablet now, and must not get the credit.
    expect((await loadStats()).size).toBe(0);
    expect(readPlayerLevel()).toBe(1);
    expect(readPlayerLevel("main")).toBe(2);

    await become("parent");
    await sync();
    expect((await getResult(sessionId))?.answers[0]?.verdict).toBe("correct");
    expect((await getResult(sessionId))?.session.points).toBeGreaterThan(0);
  });

  it("changes nothing when everything is delivered a second time", async () => {
    await become("parent");
    await give();
    await sync();
    await become("child");
    await sync();
    const sessionId = await play("correct");
    await sync();

    await db.meta.clear();
    await sync();
    expect(await listTexts()).toHaveLength(1);
    expect((await listMyLessons())[0]?.sessionId).toBe(sessionId);
  });

  it("asks for another reading when the same text is sent again", async () => {
    await become("parent");
    await give();
    await sync();
    await become("child");
    await sync();
    await play("correct");
    await sync();

    await become("parent");
    await new Promise((resolve) => setTimeout(resolve, 5));
    await give();
    await sync();
    await become("child");
    await sync();
    const open = (await listMyLessons()).filter((lesson) => !lesson.sessionId);
    expect(open).toHaveLength(1);
    expect(await listTexts()).toHaveLength(1);
  });

  it("goes only to the child it is for", async () => {
    await become("child");
    const sibling = addProfile();
    await reportChildren();
    const key = childKey(sibling.id);
    await sync();

    await become("parent");
    await sync();
    expect((await listChildren()).map((child) => child.key)).toContain(key);
    await give(key);
    await give("another-tablet:main");
    await sync();

    await become("child");
    await sync();
    expect(await listMyLessons()).toHaveLength(0);
    switchProfile(sibling.id);
    expect(await listMyLessons()).toHaveLength(1);
    expect(await listLessons()).toHaveLength(1);
  });

  it("can be taken back before it is read", async () => {
    await become("parent");
    await give();
    await sync();
    await become("child");
    await sync();
    await become("parent");
    await withdrawLesson((await listLessons())[0]!.id);
    await sync();
    await become("child");
    await sync();
    expect(await listMyLessons()).toHaveLength(0);
  });
});

describe("when something goes wrong", () => {
  it("skips a box it cannot open and still takes the next one", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await fake.server.put(keys.token, "lesson:bad", new ArrayBuffer(40));
    await become("parent");
    await give();
    await sync();
    await become("child");
    await sync();
    expect(await listMyLessons()).toHaveLength(1);
    quiet.mockRestore();
  });

  it("keeps what was queued while the last value was on its way", async () => {
    await become("parent");
    await queue("receipt:1", { kind: "receipt", id: "1", at: 1 });
    const slow: Transport = {
      ...fake.server,
      put: async (...args) => {
        await queue("receipt:1", { kind: "receipt", id: "1", at: 2 });
        return fake.server.put(...args);
      },
    };
    await pushAll(slow, keys);
    expect((await readOutbox())[0]?.value).toMatchObject({ at: 2 });
  });

  it("does not queue rounds on a device that is not a linked tablet", async () => {
    await saveText({ title: "Fox", body: BODY, lang: "en" });
    await play("correct");
    expect(await readOutbox()).toEqual([]);
  });
});

describe("linking", () => {
  const connect = () => Promise.resolve(fake.server);

  it("creates a family, joins it by code, and refuses a code nobody has", async () => {
    expect(await createFamily("parent", connect)).toBe("linked");
    const made = readLink()!;
    expect(made.role).toBe("parent");
    expect(await joinFamily(made.code, "child", connect)).toBe("linked");
    expect(readLink()).toEqual({ code: made.code, role: "child" });

    writeLink(null);
    expect(await joinFamily(newFamilyCode(), "child", connect)).toBe("unknown-code");
    expect(readLink()).toBeNull();
  });

  it("erases the server's copy and leaves the texts", async () => {
    await become("parent");
    await give();
    await sync();
    expect(await eraseFamily(connect)).toBe(true);
    expect(fake.families.size).toBe(0);
    expect(readLink()).toBeNull();
    expect(await listTexts()).toHaveLength(1);
    expect(deviceId()).toBeTruthy();
  });
});
