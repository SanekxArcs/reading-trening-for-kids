import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, Eraser, Highlighter, Mic, Pause, Play, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/i18n/useI18n";
import { useSettings } from "@/settings/useSettings";
import { useReadingTimer } from "./useReadingTimer.ts";
import { reportRound } from "@/family/messages";
import { useLessonSettings } from "@/family/useFamily";
import { getQuestionsFor } from "@/quiz/questionSource.ts";
import {
  getText,
  listAllSessions,
  loadStats,
  recordReadAloud,
  startSession,
} from "@/data/repositories";
import { useRecorder } from "@/voice/useRecorder";
import { useSpeaker } from "@/voice/useSpeaker";
import { aiContext, isAiConfigured, requestReadAloud } from "@/ai/service";
import { ModeChoice } from "@/components/ModeChoice";
import { NotFound } from "@/components/NotFound";
import { ReaderMenu } from "@/components/ReaderMenu";
import { LeaveButton } from "@/components/LeaveButton";
import { ReadingCanvas, type ReadingCanvasHandle } from "./ReadingCanvas.tsx";
import { splitSentences } from "@/engine";
import {
  countChars,
  speedFlag,
  syllables,
  warmupWords,
  type StoredText,
  type TextLang,
} from "@/engine";

/**
 * The reading screen.
 *
 * Three jobs, in order of how much they matter: measure the time honestly, be
 * comfortable to read from, and get out of the way. The controls are
 * deliberately few — a pause and one menu — because every extra button is one
 * more thing a seven-year-old can press instead of reading.
 */
export function ReadScreen() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { textId } = useParams<{ textId: string }>();
  const { settings: own, update } = useSettings();
  const { settings, lesson, ready } = useLessonSettings(textId, own);
  const timer = useReadingTimer();
  const recorder = useRecorder();
  /**
   * Reading aloud needs both a microphone and a model to transcribe with.
   *
   * With either missing this silently becomes ordinary silent reading rather
   * than a broken screen — and the choice below is not offered at all, so a
   * child is never handed a button that cannot work.
   */
  const canReadAloud = recorder.phase !== "unsupported" && isAiConfigured();
  const aloud = settings.readingMode === "aloud" && canReadAloud;

  const [found, setFound] = useState<StoredText | "missing" | null>(null);
  const text = found === "missing" ? null : found;
  const [starting, setStarting] = useState(false);
  const speak = useSpeaker(text?.lang ?? "uk");
  /** The leave dialog only restarts a clock that it stopped itself. */
  const pausedByDialog = useRef(false);

  /**
   * The finger-under-the-line, for a child who keeps losing their place.
   *
   * Off until asked for, because while it is on the page cannot be scrolled —
   * the canvas has to take the touches to draw with them.
   */
  const [pen, setPen] = useState(false);
  const [hasInk, setHasInk] = useState(false);
  const canvas = useRef<ReadingCanvasHandle | null>(null);

  useEffect(() => {
    if (!textId) return;
    void getText(textId).then((loaded) => setFound(loaded ?? "missing"));
  }, [textId]);

  /**
   * Questions are fetched while the child reads, not after.
   *
   * With no key this is instant, but the moment Gemini is wired in this is the
   * window that hides the whole round-trip: by the time they press "I've read
   * it", the set is already waiting.
   */
  const [prepared, setPrepared] = useState(false);
  useEffect(() => {
    if (!text || timer.phase !== "running" || prepared) return;
    void getQuestionsFor(text, settings).then(() => setPrepared(true));
  }, [text, timer.phase, prepared, settings]);

  /**
   * The words this child has tripped over before, from anywhere.
   *
   * Two sources, both already being collected: the vocabulary questions they
   * got wrong, and the words they stumbled over reading aloud. Neither costs a
   * request, and this is what they were being kept for.
   */
  const [struggled, setStruggled] = useState<readonly string[]>([]);
  useEffect(() => {
    if (!settings.warmupEnabled) return;
    void (async () => {
      const [stats, sessions] = await Promise.all([loadStats(), listAllSessions()]);
      const missed = [...stats.entries()]
        .filter(([statId, stat]) => statId.startsWith("w:") && stat.correct < stat.attempts)
        .map(([statId]) => statId.slice(2));
      const stumbled = sessions.slice(0, 10).flatMap((session) => session.stumbled ?? []);
      setStruggled([...missed, ...stumbled]);
    })();
  }, [settings.warmupEnabled]);

  /**
   * A look at the hardest words before the clock starts.
   *
   * Pre-exposure is the cheapest thing in the app that actually improves a
   * reading: the child decodes the two hard words once, in their own time, and
   * the timing that follows measures reading rather than one unlucky word.
   */
  const warmup = useMemo(
    () =>
      text && settings.warmupEnabled
        ? warmupWords(text.body, { lang: text.lang, level: settings.level, struggled })
        : [],
    [text, settings.warmupEnabled, settings.level, struggled],
  );

  const readingStyle = useMemo(
    () => ({
      fontSize: `${settings.fontScale}rem`,
      lineHeight: settings.lineHeight,
    }),
    [settings.fontScale, settings.lineHeight],
  );

  const { pause: pauseRecording, resume: resumeRecording } = recorder;
  useEffect(() => {
    if (timer.phase === "paused") pauseRecording();
    if (timer.phase === "running") resumeRecording();
  }, [timer.phase, pauseRecording, resumeRecording]);

  if (found === "missing") return <NotFound />;
  if (!text || !ready) return null;

  const finish = async () => {
    setStarting(true);
    const readingMs = timer.stop();
    const recording = aloud ? await recorder.stop() : null;

    const set = await getQuestionsFor(text, settings);
    const session = await startSession({
      textId: text.id,
      cacheKey: set.cacheKey,
      level: settings.level,
      readingMs,
      wordCount: text.wordCount,
      charCount: countChars(text.body),
      speedCounts: speedFlag(text.wordCount, readingMs) === "ok",
    });

    if (!session) {
      setStarting(false);
      return;
    }

    /**
     * The child moves on to the questions while this runs.
     *
     * A five-minute recording is the heaviest request the app makes, and making
     * a seven-year-old watch a spinner for it would be the worst possible place
     * to spend their patience. The result lands on the session by the time the
     * quiz is over, and if it never lands, the silent-reading figures stand on
     * their own.
     */
    if (recording) {
      const context = aiContext();
      if (context) {
        void requestReadAloud(context, {
          sentences: splitSentences(text.body, text.lang),
          original: text.body,
          audio: recording.part,
          durationMs: recording.durationMs,
        })
          .then((outcome) =>
            recordReadAloud(session.id, {
              oralWpm: outcome.stats.wordsPerMinute,
              oralAccuracy: outcome.stats.accuracy,
              stumbled: outcome.stumbled,
              transcript: outcome.transcript,
            }),
          )
          // The quiz may have ended, and been reported, before this came back.
          .then(() => reportRound(session.id))
          .catch(() => {
            // Silent on purpose: the child is answering questions, and there is
            // nothing here they could act on.
          });
      }
    }

    navigate(`/quiz/${session.id}`, { replace: true });
  };

  // ─── Before the clock starts ────────────────────────────────────────────
  if (timer.phase === "idle") {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 p-4">
        <header className="flex items-center gap-2">
          <Button asChild variant="ghost" size="icon" aria-label={t("back")}>
            <Link to="/">
              <ArrowLeft />
            </Link>
          </Button>
          <h1 className="min-w-0 flex-1 truncate font-display text-xl font-bold">{text.title}</h1>
          <ReaderMenu settings={settings} update={update} />
        </header>

        <Card>
          <CardContent className="flex flex-col items-center gap-6 py-6 text-center">
            <p className="font-display text-3xl font-bold">{t("ready")}</p>
            <p className="text-muted-foreground">
              {t("wordsCount", { count: text.wordCount })} ·{" "}
              {t("sentencesCount", { count: text.sentenceCount })}
            </p>
            {/* Changed here, where the child is about to read, rather than
                behind the parent PIN. It still writes through to the same
                setting, so tonight's choice is tomorrow's default. A text a
                parent gave to read already says how, so there is no choice. */}
            {!lesson && (
              <ModeChoice
                label={t("readingMode")}
                value={aloud ? "aloud" : "silent"}
                onChange={(readingMode) => update({ readingMode })}
                options={[
                  { id: "silent", label: t("readingModeSilent"), icon: <BookOpen /> },
                  {
                    id: "aloud",
                    label: t("readingModeAloud"),
                    icon: <Mic />,
                    available: canReadAloud,
                  },
                ]}
              />
            )}

            {aloud && <p className="text-muted-foreground">{t("readAloudHint")}</p>}

            {warmup.length > 0 && (
              <div className="flex w-full flex-col items-center gap-2">
                <p className="text-sm text-muted-foreground">{t("warmupTitle")}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {warmup.map((word) => (
                    <WarmupWord key={word} word={word} lang={text.lang} speak={speak} />
                  ))}
                </div>
                {speak && <p className="text-sm text-muted-foreground">{t("sayWord")}</p>}
              </div>
            )}

            <Button
              size="lg"
              className="h-16 px-10 text-xl"
              onClick={() => {
                if (aloud) void recorder.start();
                timer.start();
              }}
            >
              {aloud && <Mic />}
              {t("startReading")}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ─── Reading ────────────────────────────────────────────────────────────
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 px-4 pb-8">
      {/* No clock on screen. It is running, but a child who can see it reads
          against it, and then the number measures the racing. */}
      <header className="sticky top-0 z-20 -mx-4 flex items-center justify-between gap-2 border-b border-border/60 bg-background/95 px-4 py-2 backdrop-blur">
        {/* No session exists yet while the clock is running, so leaving costs
            nothing but the time — nothing half-recorded is left behind. */}
        <LeaveButton
          onLeave={() => navigate("/", { replace: true })}
          onOpenChange={(open) => {
            if (open) {
              pausedByDialog.current = timer.phase === "running";
              timer.pause();
            } else if (pausedByDialog.current) {
              pausedByDialog.current = false;
              timer.resume();
            }
          }}
        />

        <div className="flex items-center gap-1">
          {aloud && recorder.phase === "recording" && timer.phase === "running" && (
            <Mic
              className="mx-2 size-5 animate-pulse text-wrong"
              role="img"
              aria-label={t("listening")}
            />
          )}
          {/* Turned on from the menu, but turned off here: while it is on the
              page does not scroll, and the way out of that has to be in sight. */}
          {hasInk && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("drawClear")}
              onClick={() => canvas.current?.clear()}
            >
              <Eraser />
            </Button>
          )}
          {pen && (
            <Button size="icon" aria-pressed aria-label={t("draw")} onClick={() => setPen(false)}>
              <Highlighter />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label={timer.phase === "paused" ? t("resume") : t("pauseReading")}
            onClick={timer.phase === "paused" ? timer.resume : timer.pause}
          >
            {timer.phase === "paused" ? <Play /> : <Pause />}
          </Button>
          <ReaderMenu
            settings={settings}
            update={update}
            pen={{ on: pen, toggle: () => setPen((current) => !current) }}
          />
        </div>
      </header>

      {timer.phase === "paused" ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-6 py-16 text-center">
            {/* The text is hidden while paused. Otherwise "pause" would be a
                button that stops the clock and leaves the page readable. */}
            <p className="font-display text-2xl font-bold">{t("readingPaused")}</p>
            <Button size="lg" onClick={timer.resume}>
              <Play />
              {t("resume")}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="relative">
            <article
              className="font-sans whitespace-pre-wrap"
              style={readingStyle}
              lang={text.lang}
              data-dyslexic={settings.dyslexicFont || undefined}
            >
              {text.body}
            </article>
            {/* Keyed on everything that reflows the text: a new key is a new
                canvas, which is the simplest possible wipe and the only one that
                cannot leave a mark pointing at the wrong word. */}
            <ReadingCanvas
              key={`${settings.fontScale}-${settings.lineHeight}-${String(settings.dyslexicFont)}`}
              active={pen}
              handle={canvas}
              onInk={setHasInk}
            />
          </div>

          {/* After the last word, not floating over the text: reaching it means
              having got there, and it covers no line on the way. */}
          <Button
            size="lg"
            className="mt-6 h-16 w-full text-xl"
            disabled={starting}
            onClick={() => void finish()}
          >
            {t("iHaveRead")}
          </Button>
        </>
      )}
    </div>
  );
}

/** A hard word, taken apart into syllables and said out loud on a tap. */
function WarmupWord({
  word,
  lang,
  speak,
}: {
  word: string;
  lang: TextLang;
  speak: ((word: string) => void) | null;
}) {
  const shown = (
    <>
      <span className="sr-only">{word}</span>
      <span aria-hidden>{syllables(word, lang).join("·")}</span>
    </>
  );
  const look = "flex min-h-14 items-center gap-2 rounded-2xl bg-muted px-4 text-xl font-semibold";
  if (!speak) {
    return (
      <span className={look} lang={lang}>
        {shown}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={`${look} outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50`}
      lang={lang}
      onClick={() => speak(word)}
    >
      {shown}
      <Volume2 className="size-5 text-primary" aria-hidden />
    </button>
  );
}
