import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  HelpCircle,
  Keyboard,
  ListChecks,
  Mic,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/useI18n";
import { useSettings } from "@/settings/useSettings";
import { reportRound } from "@/family/messages";
import { useLessonSettings } from "@/family/useFamily";
import { OrderQuestion } from "./OrderQuestion.tsx";
import { useQuiz, type RecordedAnswer } from "./useQuiz.ts";
import { getStoredQuestions } from "./questionSource.ts";
import { resolveAnswers } from "./resolveAnswers.ts";
import { useSpeech } from "@/voice/useSpeech";
import { ModeChoice } from "@/components/ModeChoice";
import { NotFound } from "@/components/NotFound";
import { ReaderMenu } from "@/components/ReaderMenu";
import { LeaveButton } from "@/components/LeaveButton";
import {
  finishSession,
  getSession,
  getText,
  recordOutcome,
  saveAnswers,
} from "@/data/repositories";
import type { StoredSession } from "@/data/db";
import {
  choicesFor,
  isGoalReached,
  roundTarget,
  scoreAnswers,
  skillId,
  splitSentences,
  wordId,
  type Question,
  type ReadingSettings,
  type StoredText,
} from "@/engine";
import { playSound } from "@/lib/sound";
import { celebrateCombo } from "@/lib/celebrate";
import { readPlayerLevel, raisePlayerLevel } from "@/lib/playerLevel";

interface Loaded {
  session: StoredSession;
  text: StoredText;
  questions: Question[];
}

/**
 * The test.
 *
 * One question at a time, the text gone, no way back to it. That is the whole
 * design: with the text on screen this measures how well a child can search a
 * page, which is a different and much easier skill than understanding what they
 * read.
 */
export function QuizScreen() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { sessionId } = useParams<{ sessionId: string }>();
  const { settings: own, update } = useSettings();
  const [loaded, setLoaded] = useState<Loaded | "missing" | null>(null);
  const textId = loaded && loaded !== "missing" ? loaded.text.id : undefined;
  const { settings, lesson, ready } = useLessonSettings(textId, own);

  useEffect(() => {
    if (!sessionId) return;
    void (async () => {
      const session = await getSession(sessionId);
      const text = session && (await getText(session.textId));
      if (!session || !text) return setLoaded("missing");
      const questions = await getStoredQuestions(session.cacheKey, session.textId, session.level);
      setLoaded({ session, text, questions });
    })();
  }, [sessionId]);

  if (!loaded) return null;
  if (loaded === "missing") return <NotFound />;
  if (!ready) return null;
  return (
    <QuizBody
      loaded={loaded}
      settings={settings}
      given={lesson !== null}
      update={update}
      navigate={navigate}
      t={t}
    />
  );
}

interface BodyProps {
  loaded: Loaded;
  settings: ReadingSettings;
  /** A parent gave this text to read, and chose how it is answered. */
  given: boolean;
  update: (patch: Partial<ReadingSettings>) => void;
  navigate: ReturnType<typeof useNavigate>;
  t: ReturnType<typeof useI18n>["t"];
}

function QuizBody({ loaded, settings, given: assigned, update, navigate, t }: BodyProps) {
  const { session, text, questions } = loaded;

  // The level the questions were made for, not whatever is set by now.
  const { level } = session;
  const dyslexic = settings.dyslexicFont;
  // Read once per round: a level earned mid-round must not move the target the
  // child is currently playing towards.
  const [playerLevel] = useState(() => readPlayerLevel());
  const target = roundTarget(questions, settings, playerLevel);

  const sentences = useMemo(() => splitSentences(text.body, text.lang), [text]);

  const persist = async (answers: readonly RecordedAnswer[]) => {
    // The one place the model is asked about answers, and only about the ones
    // the local matcher could not settle. It runs under the "checking your
    // answers" screen, so the wait is somewhere rather than nowhere.
    const resolved = await resolveAnswers(answers, sentences, text.lang, level);

    await saveAnswers(
      resolved.answers.map((answer) => ({
        sessionId: session.id,
        questionId: answer.question.id,
        question: answer.question,
        given: answer.given,
        verdict: answer.verdict,
        judgedBy: answer.judgedBy,
        ms: answer.ms,
        usedHint: answer.usedHint,
        sentence: sentences[answer.question.sentenceIndex]?.text ?? "",
      })),
    );

    /**
     * Mastery only records what was actually judged.
     *
     * An `unsure` answer is not evidence of anything yet — folding it in as a
     * failure would quietly tell the progress screen a child is weak at
     * inference when all that happened is nobody has looked at their answer.
     */
    const now = Date.now();
    for (const answer of resolved.answers) {
      if (answer.verdict === "unsure") continue;
      const outcome = {
        isCorrect: answer.verdict === "correct",
        ms: answer.ms,
        level,
        aided: answer.usedHint,
      };
      await recordOutcome(skillId(answer.question.type, level), outcome, now);
      if (answer.question.type === "vocabulary" && !outcome.isCorrect) {
        await recordOutcome(wordId(answer.question.canonicalAnswer), outcome, now);
      }
    }

    // Scored again from the final verdicts: the hardest answers are settled only
    // now, and the total that was climbing on screen could not include them.
    const score = scoreAnswers(resolved.answers, level);
    const goalReached = isGoalReached(score, target);
    // The level moves here, once, where the round genuinely ends — not on the
    // result screen, which can be opened again from the progress list.
    if (goalReached) raisePlayerLevel();

    await finishSession(session.id, {
      points: score.points,
      bestStreak: score.bestStreak,
      goalReached,
      goalTarget: target,
      playerLevel,
    });
    await reportRound(session.id);
    // Only the first completion counts. A quiz with no target is done by finishing it.
    if (resolved.answers.length > 0 && session.finishedAt === null) {
      window.KidMode?.done(target === null || goalReached);
    }
    navigate(`/result/${session.id}`, { replace: true });
  };

  const quiz = useQuiz({
    questions,
    lang: text.lang,
    level,
    onFinish: (answers) => void persist(answers),
  });

  const { state, question } = quiz;
  const speech = useSpeech(text.lang, quiz.setTyped);
  const { cancel: stopListening } = speech;

  const choices = useMemo(
    () => (question ? choicesFor(question, questions, sentences, text.lang) : null),
    [question, questions, sentences, text.lang],
  );

  // Whatever is still being heard belongs to the question that is over.
  useEffect(() => {
    if (state.phase !== "asking") stopListening();
  }, [state.phase, stopListening]);

  /**
   * The answer said out loud, once per question.
   *
   * Keyed on the question index rather than on the verdict, so a re-render
   * during the reveal cannot play the same sound twice — the same reason the
   * reveal timer is keyed that way.
   */
  useEffect(() => {
    if (state.phase !== "revealed" || !state.lastVerdict) return;
    playSound(
      state.lastVerdict === "correct"
        ? "correct"
        : state.lastVerdict === "unsure"
          ? "pending"
          : "wrong",
      settings.soundEnabled,
    );
    if (state.lastVerdict === "correct" && state.score.goodStreak >= 3) {
      playSound("comboUp", settings.soundEnabled);
      celebrateCombo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.index]);

  const options = settings.answerMode === "choice" ? choices : null;
  const typing = !options && !question?.items;
  const voice = typing && settings.answerMode === "voice" && speech.supported;

  // With nothing to type into, focus would be left on a button that is gone.
  // The question takes it instead, which also has it read out.
  const prompt = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (state.phase === "asking" && state.index > 0 && !typing) prompt.current?.focus();
  }, [state.phase, state.index, typing]);

  if (state.phase === "finished" || !question) {
    return (
      <div
        className="mx-auto flex min-h-dvh w-full max-w-2xl items-center justify-center p-4"
        role="status"
      >
        <p className="font-display text-xl text-muted-foreground">{t("checkingAnswers")}</p>
      </div>
    );
  }

  const revealing = state.phase === "revealed";
  const missed = revealing && state.lastVerdict === "incorrect";
  const given = revealing ? (state.answers.at(-1)?.given ?? "") : "";
  const sentence = sentences[question.sentenceIndex]?.text ?? "";
  // Owned by the reducer, which clears it with everything else that belongs to
  // one question. It used to be component state, and it never got cleared.
  const hintShown = state.hintOpen;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 p-4">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          {/* The round is abandoned rather than scored: the session keeps its
              `finishedAt` of null, so a test nobody finished never turns into a
              comprehension percentage on the progress screen. */}
          <LeaveButton onLeave={() => navigate("/", { replace: true })} />
          <div className="flex min-w-0 flex-col items-center text-center">
            {/* The points the child is actually playing for, climbing in front
                of them. Without this the whole scoring layer is invisible,
                which is the same as not existing. */}
            <span className="font-display text-lg font-bold text-combo tabular-nums">
              {target === null
                ? t("pointsEarned", { points: state.score.points })
                : t("pointsOfGoal", { points: state.score.points, count: target })}
            </span>
            <p className="text-sm text-muted-foreground">
              {t("questionOf", { current: state.index + 1, total: questions.length })}
            </p>
          </div>
          <ReaderMenu settings={settings} update={update} />
        </div>
        <div className="flex gap-1" aria-hidden>
          {questions.map((item, i) => (
            <span
              key={item.id}
              className={`h-1.5 flex-1 rounded-full ${
                i < state.index ? "bg-primary" : i === state.index ? "bg-primary/50" : "bg-muted"
              }`}
            />
          ))}
        </div>
      </header>

      <Card>
        <CardContent className="flex flex-col gap-6 py-4">
          <p
            ref={prompt}
            tabIndex={-1}
            className="font-display text-2xl leading-relaxed outline-none"
            lang={text.lang}
            data-dyslexic={dyslexic || undefined}
          >
            {question.prompt}
          </p>

          {missed ? (
            <Missed
              question={question}
              given={given}
              sentence={sentence}
              lang={text.lang}
              dyslexic={dyslexic}
              onNext={quiz.next}
            />
          ) : (
            <>
              {question.items ? (
                !revealing && (
                  <OrderQuestion
                    key={question.id}
                    question={question}
                    lang={text.lang}
                    onSubmit={quiz.submit}
                  />
                )
              ) : options ? (
                <div className="flex flex-col gap-3">
                  {options.map((option) => (
                    <Button
                      key={option}
                      variant={revealing && option === given ? "default" : "outline"}
                      size="lg"
                      lang={text.lang}
                      className="h-auto min-h-14 justify-start py-3 text-left text-lg whitespace-normal"
                      disabled={revealing}
                      onClick={() => quiz.submit(option)}
                    >
                      {option}
                    </Button>
                  ))}
                </div>
              ) : (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    quiz.submit();
                  }}
                  className="flex flex-col gap-3"
                >
                  <Input
                    // Remounting per question clears the field and returns focus
                    // without a separate effect to manage it.
                    key={question.id}
                    value={state.typed}
                    onChange={(event) => quiz.setTyped(event.target.value)}
                    disabled={revealing}
                    autoFocus
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    className="h-14 text-xl"
                    aria-label={t("yourAnswer")}
                  />

                  <div className="flex gap-2">
                    <Button
                      type="submit"
                      size="lg"
                      className="flex-1 text-lg"
                      disabled={revealing || state.typed.trim().length === 0}
                    >
                      {t("checkAnswer")}
                    </Button>

                    {/* The recogniser fills the box rather than submitting, so a
                        child can fix a word it misheard instead of losing the
                        answer. */}
                    {voice && (
                      <Button
                        type="button"
                        size="icon"
                        variant={speech.phase === "listening" ? "default" : "outline"}
                        disabled={revealing}
                        aria-label={
                          speech.phase === "listening" ? t("listening") : t("speakAnswer")
                        }
                        onClick={() =>
                          speech.phase === "listening" ? speech.stop() : speech.listen()
                        }
                      >
                        <Mic
                          className={speech.phase === "listening" ? "animate-pulse" : undefined}
                        />
                      </Button>
                    )}
                  </div>
                </form>
              )}

              {hintShown && (
                <p
                  className="rounded-lg bg-muted p-3 text-base"
                  lang={text.lang}
                  data-dyslexic={dyslexic || undefined}
                >
                  {sentence}
                </p>
              )}

              {!revealing && (
                <div className="flex flex-wrap gap-2">
                  {/* An honest way out. Without it a child who does not know has
                      to invent something, and the wrong word is what gets
                      practised. */}
                  <Button variant="outline" onClick={quiz.skip}>
                    {t("dontKnow")}
                  </Button>
                  {/* No single sentence proves an order of events. */}
                  {!question.items && (
                    <Button
                      variant="ghost"
                      className="h-auto min-h-12 text-left whitespace-normal text-muted-foreground"
                      aria-expanded={hintShown}
                      onClick={quiz.toggleHint}
                    >
                      {hintShown ? <EyeOff /> : <Eye />}
                      <span>
                        {hintShown ? t("hideSentence") : t("showSentence")}
                        {/* The cost is quoted while it is still a choice, and not
                            again afterwards: it has already been paid. */}
                        {!state.usedHint && <span className="block text-xs">{t("hintCost")}</span>}
                      </span>
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Always in the page, empty until there is something to say: a live
          region added together with its text is not reliably read out. */}
      <div role="status">
        {revealing && !missed && (
          <p
            className={`flex items-center justify-center gap-3 rounded-3xl p-5 text-xl font-bold ${
              state.lastVerdict === "correct"
                ? "bg-correct/12 text-correct"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {/* Icon and text together, never colour alone. */}
            {state.lastVerdict === "correct" ? <Check aria-hidden /> : <HelpCircle aria-hidden />}
            {state.lastVerdict === "correct" ? t("answerRight") : t("grownUpWillCheck")}
          </p>
        )}
      </div>

      <div className="mt-auto flex flex-col gap-3">
        {/* Switched here, mid-round, by whoever is answering. It writes through
            to the same setting the parent screen shows, so a child who prefers
            speaking does not have to re-choose every evening. Not offered when
            a parent already chose it for this text. */}
        {!assigned && !question.items && !missed && (
          <ModeChoice
            label={t("answerMode")}
            value={options ? "choice" : voice ? "voice" : "type"}
            onChange={(answerMode) => update({ answerMode })}
            options={[
              {
                id: "choice",
                label: t("answerModeChoice"),
                icon: <ListChecks />,
                available: choices !== null,
              },
              { id: "type", label: t("answerModeType"), icon: <Keyboard /> },
              {
                id: "voice",
                label: t("answerModeVoice"),
                icon: <Mic />,
                // The browser recogniser, not the model: no key needed, and
                // nothing to offer where the browser has no recogniser.
                available: speech.supported,
              },
            ]}
          />
        )}
        <p className="text-center text-sm text-muted-foreground">{t("textIsHidden")}</p>
      </div>
    </div>
  );
}

/**
 * A wrong answer, and the one moment it can teach something.
 *
 * What was right and where the text said so, while the question is still in
 * mind. It stays until the child has finished with it: a second and a half was
 * not enough to read one word, let alone the sentence.
 */
function Missed({
  question,
  given,
  sentence,
  lang,
  dyslexic,
  onNext,
}: {
  question: Question;
  given: string;
  sentence: string;
  lang: string;
  dyslexic: boolean;
  onNext: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-4">
      <div role="alert" className="flex flex-col gap-3">
        <p className="flex items-center gap-2 text-lg font-bold text-wrong">
          <X aria-hidden />
          {t("answerWrong")}
        </p>
        {given && !question.items && (
          <p className="text-muted-foreground">{t("yourAnswerWas", { answer: given })}</p>
        )}
        {question.items ? (
          <ol className="flex flex-col gap-2 rounded-2xl bg-correct/12 p-4 text-lg" lang={lang}>
            {question.items.map((item, index) => (
              <li key={item} className="flex gap-3">
                <span className="font-display font-bold text-correct">{index + 1}</span>
                {item}
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-2xl bg-correct/12 p-4 text-lg font-semibold">
            {t("correctAnswerIs", { answer: question.canonicalAnswer })}
          </p>
        )}
        {sentence && !question.items && (
          <p
            className="rounded-2xl bg-muted p-4 text-lg"
            lang={lang}
            data-dyslexic={dyslexic || undefined}
          >
            {sentence}
          </p>
        )}
      </div>
      <Button size="lg" className="text-lg" autoFocus onClick={onNext}>
        {t("next")}
        <ArrowRight />
      </Button>
    </div>
  );
}
