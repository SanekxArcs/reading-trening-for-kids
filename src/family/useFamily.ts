import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { safeRead, type StoredLesson } from "@/data/db";
import { listChildren, listLessons, listResults, readOutbox } from "@/data/family";
import type { ReadingSettings } from "@/engine";
import { listMyLessons } from "./messages.ts";

/** Live views of what the link has brought. Undefined until first read. */

export const useLessons = () => useLiveQuery(() => safeRead(listLessons, []));
export const useMyLessons = () => useLiveQuery(() => safeRead(listMyLessons, []));
export const useResults = () => useLiveQuery(() => safeRead(listResults, []));
export const useRemoteChildren = () => useLiveQuery(() => safeRead(listChildren, []));
export const useWaiting = () =>
  useLiveQuery(() => safeRead(async () => (await readOutbox()).length, 0));

/**
 * The settings a text is played with.
 *
 * A parent who gave this text to read also said how: at what level, silently or
 * aloud, tapping or typing. That holds for this text only. The child's own
 * settings are not touched, so the next text from the library is as it was.
 */
export function useLessonSettings(
  textId: string | undefined,
  own: ReadingSettings,
): { settings: ReadingSettings; lesson: StoredLesson | null; ready: boolean } {
  const [found, setFound] = useState<{ textId: string; lesson: StoredLesson | null } | null>(null);

  // Read once, not live: a lesson arriving mid-round must not change the rules.
  useEffect(() => {
    if (!textId) return;
    let current = true;
    void (async () => {
      const lessons = await safeRead(listMyLessons, []);
      if (!current) return;
      setFound({ textId, lesson: lessons.find((item) => item.textId === textId) ?? null });
    })();
    return () => {
      current = false;
    };
  }, [textId]);

  const ready = found !== null && found.textId === textId;
  const lesson = ready ? found.lesson : null;
  const settings = useMemo(
    () =>
      lesson
        ? {
            ...own,
            level: lesson.level,
            readingMode: lesson.readingMode,
            answerMode: lesson.answerMode,
          }
        : own,
    [own, lesson],
  );
  return { settings, lesson, ready };
}
