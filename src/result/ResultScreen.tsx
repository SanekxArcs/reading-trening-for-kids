import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Home, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AnswerList } from "@/components/AnswerList";
import { NotFound } from "@/components/NotFound";
import { Stat } from "@/components/Stat";
import { useI18n } from "@/i18n/useI18n";
import { getSession, getText, listAllSessions, listAnswers, listTexts } from "@/data/repositories";
import type { StoredAnswer, StoredSession } from "@/data/db";
import { reportRound } from "@/family/messages";
import { celebrateWin } from "@/lib/celebrate";
import { playSound } from "@/lib/sound";
import { nextText } from "@/library/nextText";
import { settleAnswer } from "@/quiz/settleAnswer";
import { PinGate } from "@/settings/PinGate";
import { useSettings } from "@/settings/useSettings";
import {
  displayPercent,
  displayRate,
  sessionMetrics,
  splitSentences,
  type StoredText,
} from "@/engine";

interface Loaded {
  session: StoredSession;
  text: StoredText;
  answers: StoredAnswer[];
  previous: StoredSession | null;
  next: StoredText | null;
}

/**
 * What the reading was worth.
 *
 * Three numbers across the top, then every question with what the child wrote,
 * what the answer was, and the sentence it came from. That last part is the
 * teaching moment and it costs nothing — the sentence index was already needed
 * to verify the question was fair in the first place.
 */
export function ResultScreen() {
  const { t } = useI18n();
  const { settings } = useSettings();
  const { sessionId } = useParams<{ sessionId: string }>();
  const [loaded, setLoaded] = useState<Loaded | "missing" | null>(null);
  /** A grown-up is going through the answers nobody could judge. */
  const [checking, setChecking] = useState(false);

  /**
   * The celebration, once per opening of this result.
   *
   * Fired from the session rather than recomputed, so re-opening an old good
   * evening from the progress list celebrates it again — and so a result can
   * never congratulate a child for a goal they did not actually reach.
   */
  const reached = loaded !== null && loaded !== "missing" && loaded.session.goalReached === true;
  useEffect(() => {
    if (!reached) return;
    celebrateWin();
    playSound("win", settings.soundEnabled);
  }, [reached, settings.soundEnabled]);

  useEffect(() => {
    if (!sessionId) return;
    void (async () => {
      const session = await getSession(sessionId);
      if (!session) return setLoaded("missing");
      const [text, answers, all, texts] = await Promise.all([
        getText(session.textId),
        listAnswers(session.id),
        listAllSessions(),
        listTexts(),
      ]);
      if (!text) return setLoaded("missing");

      // The most recent finished session before this one, for the comparison.
      const previous =
        all
          .filter(
            (other) =>
              other.textId === text.id &&
              other.startedAt < session.startedAt &&
              other.finishedAt !== null &&
              other.speedCounts,
          )
          .toSorted((a, b) => b.startedAt - a.startedAt)[0] ?? null;

      setLoaded({ session, text, answers, previous, next: nextText(texts, all, text.id) });
    })();
  }, [sessionId]);

  if (!loaded) return null;
  if (loaded === "missing") return <NotFound />;

  const { session, text, answers, previous, next } = loaded;

  const settle = async (answerId: string, verdict: "correct" | "incorrect") => {
    const settled = await settleAnswer(session, answers, answerId, verdict);
    setLoaded({ ...loaded, ...settled });
    void reportRound(session.id);
  };
  const sentences = splitSentences(text.body, text.lang);

  const metrics = sessionMetrics({
    wordCount: session.wordCount,
    charCount: session.charCount,
    readingMs: session.readingMs,
    verdicts: answers.map((answer) => answer.verdict),
    answerMs: answers.map((answer) => answer.ms),
  });

  const percent = displayPercent(metrics.comprehension.score);
  const wpm = displayRate(metrics.wordsPerMinute);

  const previousWpm = previous
    ? displayRate((previous.wordCount * 60_000) / previous.readingMs)
    : null;
  const delta = previousWpm === null || !metrics.speedCounts ? null : wpm - previousWpm;

  const pending = answers.some((answer) => answer.verdict === "unsure");

  const page = (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 p-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="min-w-0 font-display text-2xl font-bold">{text.title}</h1>
        <Button asChild variant="ghost" size="icon" aria-label={t("library")}>
          <Link to="/">
            <Home />
          </Link>
        </Button>
      </header>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label={t("comprehension")} value={percent === null ? "—" : `${percent}%`} />
        <Stat
          label={t("speed")}
          value={metrics.speedCounts ? String(wpm) : "—"}
          unit={metrics.speedCounts ? t("wpmUnit") : undefined}
        />
        <Stat
          label={t("effectiveSpeed")}
          value={
            metrics.speedCounts && percent !== null
              ? String(displayRate(metrics.effectiveWpm))
              : "—"
          }
          unit={metrics.speedCounts && percent !== null ? t("wpmUnit") : undefined}
          highlight
        />
      </div>

      {/* Only when the child actually read aloud. Reading speed out loud and
          silently are different numbers and are never mixed. */}
      {session.oralWpm !== undefined && (
        <div className="grid grid-cols-2 gap-3">
          <Stat
            label={`${t("speed")} · ${t("readingModeAloud")}`}
            value={String(displayRate(session.oralWpm))}
            unit={t("wpmUnit")}
          />
          <Stat
            label={`${t("comprehension")} · ${t("readingModeAloud")}`}
            value={`${displayPercent(session.oralAccuracy ?? 0)}%`}
          />
        </div>
      )}

      {/* The game layer, finally visible to the child: what the round was
          worth, the best run in it, and — when they got there — the level they
          just earned. Written down when the quiz ended rather than recomputed,
          so it agrees with the number they watched climbing. */}
      {session.points !== undefined && (
        <Card className={session.goalReached ? "border-combo" : undefined}>
          <CardContent className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 py-4 text-center">
            <span className="font-display text-xl font-bold text-combo tabular-nums">
              {t("pointsEarned", { points: session.points })}
            </span>
            {session.bestStreak !== undefined && session.bestStreak > 1 && (
              <span className="text-sm text-muted-foreground">
                {t("bestStreak", { count: session.bestStreak })}
              </span>
            )}
            {session.goalReached && (
              <span className="flex items-center gap-1 font-display font-bold">
                <Sparkles className="size-4" aria-hidden />
                {t("goalReached")}
                {session.playerLevel !== undefined &&
                  ` · ${t("levelUp", { count: session.playerLevel + 1 })}`}
              </span>
            )}
          </CardContent>
        </Card>
      )}

      {!metrics.speedCounts && (
        <p className="rounded-lg bg-muted p-3 text-center text-sm text-muted-foreground">
          {metrics.speed === "too_slow" ? t("readTooSlow") : t("readTooFast")}
        </p>
      )}

      {delta !== null && delta !== 0 && (
        <p className="text-center text-sm text-muted-foreground">
          {delta > 0
            ? t("fasterThanLast", { count: delta })
            : t("slowerThanLast", { count: -delta })}
        </p>
      )}

      <AnswerList
        answers={answers}
        lang={text.lang}
        sentences={sentences}
        onSettle={checking ? (answerId, verdict) => void settle(answerId, verdict) : undefined}
      />

      <div className="mt-auto flex flex-col gap-3">
        {pending && !checking && (
          <Button variant="ghost" onClick={() => setChecking(true)}>
            {t("checkForGrownUps")}
          </Button>
        )}
        {next && (
          <Button asChild size="lg" className="h-auto min-h-14 py-3 text-lg whitespace-normal">
            <Link to={`/read/${next.id}`}>
              {t("nextTextIs", { answer: next.title })}
              <ArrowRight />
            </Link>
          </Button>
        )}
        <Button asChild size="lg" variant={next ? "outline" : "default"}>
          <Link to={`/read/${text.id}`}>
            <RotateCcw />
            {t("readAgain")}
          </Link>
        </Button>
      </div>
    </div>
  );

  return checking ? <PinGate onBack={() => setChecking(false)}>{page}</PinGate> : page;
}
