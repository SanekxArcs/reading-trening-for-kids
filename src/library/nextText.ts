import type { StoredSession } from "@/data/db";
import type { StoredText } from "@/engine";

/**
 * What to read after this one: something new if there is anything new, and
 * otherwise whatever was read longest ago.
 */
export function nextText(
  texts: readonly StoredText[],
  sessions: readonly StoredSession[],
  currentId: string,
): StoredText | null {
  const lastRead = new Map<string, number>();
  for (const session of sessions) {
    if (session.finishedAt === null) continue;
    lastRead.set(session.textId, Math.max(lastRead.get(session.textId) ?? 0, session.finishedAt));
  }
  return (
    texts
      .filter((text) => text.id !== currentId)
      .toSorted((a, b) => (lastRead.get(a.id) ?? 0) - (lastRead.get(b.id) ?? 0))[0] ?? null
  );
}
