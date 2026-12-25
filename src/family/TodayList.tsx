import { Link } from "react-router-dom";
import { BookOpenCheck } from "lucide-react";
import { useI18n } from "@/i18n/useI18n";
import type { StoredLesson } from "@/data/db";

/**
 * What a grown-up asked for, above everything else in the library.
 *
 * Gone once it is read, so an empty screen here always means "done".
 */
export function TodayList({ lessons }: { lessons: readonly StoredLesson[] }) {
  const { t } = useI18n();
  if (lessons.length === 0) return null;

  return (
    <section aria-labelledby="today" className="flex flex-col gap-3">
      <h2 id="today" className="font-display text-xl font-bold">
        {t("todayTitle")}
      </h2>
      <ul className="flex flex-col gap-3">
        {lessons.map((lesson) => (
          <li key={lesson.id}>
            <Link
              to={`/read/${lesson.textId ?? ""}`}
              className="flex items-center gap-4 rounded-3xl border-2 border-primary bg-primary/8 p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                <BookOpenCheck className="size-8" aria-hidden />
              </span>
              <span className="flex min-w-0 flex-col gap-1">
                <span className="line-clamp-2 font-display text-lg leading-tight font-bold">
                  {lesson.title}
                </span>
                <span className="text-sm text-muted-foreground">
                  {t("wordsCount", { count: lesson.wordCount })} ·{" "}
                  {t("shareQuestionCount", { count: lesson.questionCount })}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
