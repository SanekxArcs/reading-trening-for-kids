import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Flame } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileSwitcher } from "@/components/ProfileSwitcher";
import { Stat } from "@/components/Stat";
import { useI18n } from "@/i18n/useI18n";
import { AppShell } from "@/components/AppShell";
import type { TranslationKey } from "@/i18n/translations";
import { listAllSessions, listAnswers, listTexts, loadStats } from "@/data/repositories";
import {
  comprehension,
  displayPercent,
  displayRate,
  type MasteryBand,
  type QuestionType,
} from "@/engine";
import { useSettings } from "@/settings/useSettings";
import {
  dailySeries,
  skillSummary,
  totals,
  type DayPoint,
  type SessionSummary,
  type SkillSummary,
} from "./summary.ts";

const SKILL_LABEL: Record<QuestionType, TranslationKey> = {
  literal: "skillLiteral",
  sequence: "skillSequence",
  vocabulary: "skillVocabulary",
  inference: "skillInference",
  main_idea: "skillMainIdea",
};

const BAND_LABEL: Record<MasteryBand, TranslationKey> = {
  unseen: "bandUnseen",
  learning: "bandLearning",
  practising: "bandPractising",
  known: "bandKnown",
};

/** An ordinal ramp, one hue. Never the only thing saying what a band is. */
const BAND_COLOUR: Record<MasteryBand, string> = {
  unseen: "bg-chart-empty",
  learning: "bg-mastery-1",
  practising: "bg-mastery-2",
  known: "bg-mastery-3",
};

interface Loaded {
  series: DayPoint[];
  skills: SkillSummary[];
  headline: ReturnType<typeof totals>;
  /** The latest round with an answer still waiting for a grown-up. */
  awaiting: string | null;
  recent: { id: string; title: string; percent: number | null; wpm: number | null }[];
}

export function ProgressScreen() {
  const { t } = useI18n();
  const { settings } = useSettings();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    void (async () => {
      const [sessions, texts, stats] = await Promise.all([
        listAllSessions(),
        listTexts(),
        loadStats(),
      ]);
      const titles = new Map(texts.map((text) => [text.id, text.title]));

      const finished = sessions.filter((session) => session.finishedAt !== null);
      const summaries: SessionSummary[] = await Promise.all(
        finished.map(async (session) => ({
          id: session.id,
          startedAt: session.startedAt,
          wordCount: session.wordCount,
          readingMs: session.readingMs,
          speedCounts: session.speedCounts,
          verdicts: (await listAnswers(session.id)).map((answer) => answer.verdict),
        })),
      );

      setLoaded({
        series: dailySeries(summaries, 14),
        skills: skillSummary(stats, settings.level),
        headline: totals(summaries),
        awaiting: summaries.find((item) => item.verdicts.includes("unsure"))?.id ?? null,
        recent: finished.slice(0, 10).map((session) => {
          const summary = summaries.find((item) => item.id === session.id);
          return {
            id: session.id,
            title: titles.get(session.textId) ?? "—",
            // Null while nothing has been judged, which is not the same as zero.
            percent: displayPercent(comprehension(summary?.verdicts ?? []).score),
            wpm: session.speedCounts
              ? displayRate((session.wordCount * 60_000) / session.readingMs)
              : null,
          };
        }),
      });
    })();
  }, [settings.level]);

  return (
    <AppShell>
      <header className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon" aria-label={t("back")}>
          <Link to="/">
            <ArrowLeft />
          </Link>
        </Button>
        <h1 className="min-w-0 flex-1 font-display text-2xl font-bold">{t("progress")}</h1>
        <ProfileSwitcher />
      </header>

      {loaded === null ? null : loaded.headline.sessions === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            {t("noProgressYet")}
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <Stat
              label={t("comprehension")}
              value={
                loaded.headline.comprehension === null
                  ? "—"
                  : `${displayPercent(loaded.headline.comprehension)}%`
              }
            />
            <Stat
              label={t("effectiveSpeed")}
              value={
                loaded.headline.effectiveWpm === null
                  ? "—"
                  : String(displayRate(loaded.headline.effectiveWpm))
              }
              unit={loaded.headline.effectiveWpm === null ? undefined : t("wpmUnit")}
              highlight
            />
            <Stat
              label={<Flame className="size-4" aria-hidden />}
              value={String(loaded.headline.streak)}
              unit={t("daysInARow", { count: loaded.headline.streak })}
            />
          </div>

          {loaded.awaiting && (
            <Button asChild variant="secondary" className="h-auto min-h-12 whitespace-normal">
              <Link to={`/result/${loaded.awaiting}`}>
                {t("needsReview", { count: loaded.headline.pending })}
                <ArrowRight />
              </Link>
            </Button>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("effectiveSpeed")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Chart series={loaded.series} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("skills")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {loaded.skills.map((skill) => (
                <div key={skill.type} className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
                  <span className="flex-1 text-sm">{t(SKILL_LABEL[skill.type])}</span>
                  <div className="order-last h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full ${BAND_COLOUR[skill.band]}`}
                      style={{ width: `${Math.round(skill.strength * 100)}%` }}
                      aria-hidden
                    />
                  </div>
                  {/* The band in words as well as in colour: the bar alone is
                      not readable to anyone who cannot distinguish the hues. */}
                  <span className="text-xs text-muted-foreground">{t(BAND_LABEL[skill.band])}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <ul className="flex flex-col gap-2">
            {loaded.recent.map((row) => (
              <li key={row.id}>
                <Card className="py-0">
                  <Link
                    to={`/result/${row.id}`}
                    className="flex min-h-14 items-center justify-between gap-3 rounded-3xl px-5 py-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <span className="min-w-0 flex-1 truncate font-medium">{row.title}</span>
                    <span className="shrink-0 text-sm tabular-nums">
                      {row.percent === null ? "—" : `${row.percent}%`}
                    </span>
                    <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                      {row.wpm === null ? "—" : t("wordsPerMinute", { count: row.wpm })}
                    </span>
                  </Link>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </AppShell>
  );
}

/**
 * Fourteen days of effective speed.
 *
 * Hand-rolled rather than a charting library, for the same reason the math app
 * did it: the chart is one series of fourteen bars, and a dependency for that
 * would weigh more than the feature. Every bar is a real button so the value is
 * reachable by keyboard, and the axis is labelled rather than implied.
 */
function Chart({ series }: { series: DayPoint[] }) {
  const values = series.map((point) => point.effectiveWpm ?? 0);
  const peak = Math.max(1, ...values);

  return (
    <div className="flex h-32 items-stretch gap-1">
      {series.map((point) => {
        const value = point.effectiveWpm;
        return (
          <button
            key={point.day}
            type="button"
            className="group flex min-w-0 flex-1 flex-col items-center gap-1 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"
            // Read out as "19 September, 64" rather than as an unlabelled bar.
            aria-label={`${point.day}: ${value === null ? "—" : displayRate(value)}`}
            title={`${point.day}: ${value === null ? "—" : displayRate(value)}`}
          >
            <span className="text-[10px] tabular-nums h-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">
              {value === null ? "" : displayRate(value)}
            </span>
            {/* A percentage height needs a parent with a height of its own, and
                this box is it. Without one every bar was zero pixels tall. */}
            <span className="relative w-full flex-1">
              <span
                className={`absolute inset-x-0 bottom-0 rounded-t ${value === null ? "bg-chart-empty" : "bg-chart-series"}`}
                style={{
                  height: value === null ? 2 : `${Math.max(3, Math.round((value / peak) * 100))}%`,
                }}
              />
            </span>
          </button>
        );
      })}
    </div>
  );
}
