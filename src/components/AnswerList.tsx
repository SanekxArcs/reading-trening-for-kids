import type { ReactNode } from "react";
import { Check, HelpCircle, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/i18n/useI18n";
import type { StoredAnswer } from "@/data/db";
import type { Sentence, TextLang } from "@/engine";

/**
 * Every question of a round, with what the child wrote, what the answer was,
 * and the sentence it came from.
 *
 * `onSettle` is the override, and the only place a verdict is ever changed by
 * hand. It is passed in only for a grown-up past the PIN, or every answer would
 * turn out to be right.
 */
export function AnswerList({
  answers,
  lang,
  sentences = [],
  onSettle,
}: {
  answers: readonly StoredAnswer[];
  lang: TextLang;
  /** For answers from before the sentence was kept with them. */
  sentences?: readonly Sentence[];
  onSettle?: ((answerId: string, verdict: "correct" | "incorrect") => void) | undefined;
}): ReactNode {
  const { t } = useI18n();

  return (
    <ul className="flex flex-col gap-3">
      {answers.map((answer) => {
        // The copy kept with the answer, because the text may have been edited.
        const sentence = answer.sentence ?? sentences[answer.question.sentenceIndex]?.text ?? "";
        return (
          <li key={answer.id}>
            <Card>
              <CardContent className="flex flex-col gap-2 py-4">
                <div className="flex items-start gap-2">
                  <Verdict verdict={answer.verdict} />
                  <p className="font-medium" lang={lang}>
                    {answer.question.prompt}
                  </p>
                </div>

                <p className="text-sm text-muted-foreground">
                  {t("yourAnswerWas", { answer: answer.given || "—" })}
                </p>

                {answer.verdict === "unsure" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm text-muted-foreground">{t("grownUpWillCheck")}</p>
                    {onSettle && (
                      <>
                        <p className="w-full text-sm">
                          {t("correctAnswerIs", { answer: answer.question.canonicalAnswer })}
                        </p>
                        <Button variant="outline" onClick={() => onSettle(answer.id, "correct")}>
                          <ThumbsUp />
                          {t("markCorrect")}
                        </Button>
                        <Button variant="outline" onClick={() => onSettle(answer.id, "incorrect")}>
                          <ThumbsDown />
                          {t("markWrong")}
                        </Button>
                      </>
                    )}
                  </div>
                ) : (
                  answer.verdict !== "correct" && (
                    <p className="text-sm">
                      {t("correctAnswerIs", { answer: answer.question.canonicalAnswer })}
                    </p>
                  )
                )}

                {sentence && !answer.question.items && (
                  <p className="rounded-md bg-muted p-2 text-sm" lang={lang}>
                    {t("fromSentence", { sentence })}
                  </p>
                )}
              </CardContent>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

function Verdict({ verdict }: { verdict: StoredAnswer["verdict"] }) {
  const { t } = useI18n();
  if (verdict === "correct")
    return (
      <Check className="size-5 shrink-0 text-correct" role="img" aria-label={t("answerRight")} />
    );
  if (verdict === "unsure")
    return (
      <HelpCircle
        className="size-5 shrink-0 text-muted-foreground"
        role="img"
        aria-label={t("grownUpWillCheck")}
      />
    );
  return <X className="size-5 shrink-0 text-wrong" role="img" aria-label={t("answerWrong")} />;
}
