import { db, type StoredLesson, type StoredResult } from "./db.ts";

/**
 * What the two linked devices know about each other.
 *
 * Unlike the rest of the storage layer these throw. The sync marks a box as
 * read only once it is stored, and a failure hidden here would lose a lesson
 * for good instead of having it fetched again.
 */

const CURSOR = "family_cursor";
const CHILDREN = "family_children:";

export async function readCursor(): Promise<number> {
  const row = await db.meta.get(CURSOR);
  return typeof row?.value === "number" ? row.value : 0;
}

export const writeCursor = (rev: number) => db.meta.put({ key: CURSOR, value: rev });

export const queue = (itemId: string, value: unknown) =>
  db.outbox.put({ itemId, value, stamp: crypto.randomUUID() });

export const readOutbox = () => db.outbox.toArray();

/** Only if nothing newer was queued while this value was on its way. */
export const markSent = (itemId: string, stamp: string) =>
  db.transaction("rw", db.outbox, async () => {
    if ((await db.outbox.get(itemId))?.stamp === stamp) await db.outbox.delete(itemId);
  });

/** One child on one tablet. */
export interface RemoteChild {
  key: string;
  name: string;
  avatar: string;
}

export const saveChildren = (device: string, children: RemoteChild[]) =>
  db.meta.put({ key: CHILDREN + device, value: children });

export async function listChildren(): Promise<RemoteChild[]> {
  const rows = await db.meta.where("key").startsWith(CHILDREN).toArray();
  return rows.flatMap((row) => row.value as RemoteChild[]);
}

export const saveLesson = (lesson: StoredLesson) => db.lessons.put(lesson);
export const getLesson = (id: string) => db.lessons.get(id);
export const updateLesson = (id: string, patch: Partial<StoredLesson>) =>
  db.lessons.update(id, patch);
export const deleteLesson = (id: string) => db.lessons.delete(id);

/** Newest first. */
export const listLessons = (): Promise<StoredLesson[]> =>
  // oxlint-disable-next-line unicorn/no-array-reverse
  db.lessons.orderBy("sentAt").reverse().toArray();

export const saveResult = (result: StoredResult) => db.results.put(result);
export const getResult = (id: string) => db.results.get(id);
export const updateResult = (id: string, patch: Partial<StoredResult>) =>
  db.results.update(id, patch);

/** Newest first. */
export const listResults = (): Promise<StoredResult[]> =>
  // oxlint-disable-next-line unicorn/no-array-reverse
  db.results.orderBy("finishedAt").reverse().toArray();

/** Forgets the link. Texts, rounds and results already here stay. */
export const clearFamily = () =>
  db.transaction("rw", db.meta, db.lessons, db.outbox, async () => {
    await db.meta.where("key").startsWith("family_").delete();
    await db.lessons.clear();
    await db.outbox.clear();
  });
