import { listQuestionSets } from "@/data/repositories";
import type { ReadingSettings, StoredText } from "@/engine";
import { buildPack, type Pack } from "./pack.ts";

/**
 * The best lesson this text can make, for the level being shared.
 *
 * A pack with the offline practice questions in it would be worth very little
 * to the receiver — they can generate those themselves — so the model's
 * questions are preferred. Null when the text has no approved questions at all.
 */
export async function lessonPack(
  text: StoredText,
  settings: ReadingSettings,
): Promise<Pack | null> {
  const sets = (await listQuestionSets()).filter(
    (set) => set.textId === text.id && set.approved && set.questions.length > 0,
  );
  const best =
    sets.find((set) => set.level === settings.level && set.producedBy !== "local") ??
    sets.find((set) => set.producedBy !== "local") ??
    sets.find((set) => set.level === settings.level) ??
    sets[0];
  if (!best) return null;

  return buildPack({
    text,
    questions: best.questions,
    settings: { ...settings, level: best.level },
    producedBy: best.producedBy,
  });
}
