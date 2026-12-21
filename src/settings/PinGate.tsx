import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/useI18n";
import { checkPin, clearPin, hasPin, isUnlocked, markUnlocked, setPin } from "./pin.ts";

type Step = "pin" | "adult" | "create";

/** Easy on paper, out of reach for a child who is learning to read. */
function newSum(): { a: number; b: number } {
  return { a: 12 + Math.floor(Math.random() * 8), b: 6 + Math.floor(Math.random() * 4) };
}

/**
 * Stands between a child and the parent screens.
 *
 * With a PIN it asks for the PIN. Without one it asks a sum first, because
 * otherwise whoever tapped the gear first would get to choose the PIN — and
 * that is usually the child. The same sum is the way back in for a grown-up
 * who has forgotten it. A PIN itself stays optional.
 */
export function PinGate({ children, onBack }: { children: ReactNode; onBack?: () => void }) {
  const { t } = useI18n();
  const [unlocked, setUnlocked] = useState(() => isUnlocked());
  const [step, setStep] = useState<Step>(() => (hasPin() ? "pin" : "adult"));
  const [sum, setSum] = useState(newSum);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (unlocked) return <>{children}</>;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setValue("");

    if (step === "create") {
      await setPin(value);
      setUnlocked(true);
    } else if (step === "adult") {
      if (Number(value) === sum.a * sum.b) {
        clearPin();
        setError(null);
        setStep("create");
      } else {
        // A new sum each time, or the answer could be found by trying.
        setSum(newSum());
        setError(t("adultWrong"));
      }
    } else if (await checkPin(value)) {
      setUnlocked(true);
    } else {
      setError(t("pinWrong"));
    }
  };

  const question =
    step === "adult"
      ? t("adultCheck", { answer: `${sum.a} × ${sum.b}` })
      : t(step === "pin" ? "pinPrompt" : "pinCreate");

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 p-4">
      <header className="flex items-center gap-2">
        {onBack ? (
          <Button variant="ghost" size="icon" aria-label={t("back")} onClick={onBack}>
            <ArrowLeft />
          </Button>
        ) : (
          <Button asChild variant="ghost" size="icon" aria-label={t("back")}>
            <Link to="/">
              <ArrowLeft />
            </Link>
          </Button>
        )}
      </header>

      <Card className="mt-auto mb-auto">
        <CardContent className="flex flex-col items-center gap-5 py-6">
          <Lock className="size-8 text-muted-foreground" aria-hidden />
          <p className="text-center font-display text-lg font-bold">{question}</p>

          <form className="flex w-full flex-col gap-3" onSubmit={(event) => void submit(event)}>
            <Input
              // A new field per step, so focus follows the question.
              key={step}
              type={step === "adult" ? "text" : "password"}
              inputMode="numeric"
              autoComplete="off"
              value={value}
              onChange={(event) => {
                setValue(event.target.value.replace(/\D/g, "").slice(0, 8));
                setError(null);
              }}
              className="h-14 text-center text-2xl tracking-widest"
              aria-label={question}
              autoFocus
            />

            {error && (
              <p className="text-center text-sm text-wrong" role="alert">
                {error}
              </p>
            )}

            <Button type="submit" size="lg" disabled={value.length < (step === "adult" ? 1 : 4)}>
              {step === "create" ? t("save") : t("continueOn")}
            </Button>
          </form>

          {step === "create" && (
            <Button
              variant="ghost"
              onClick={() => {
                markUnlocked();
                setUnlocked(true);
              }}
            >
              {t("pinSkip")}
            </Button>
          )}
          {step === "pin" && (
            <Button
              variant="ghost"
              className="text-muted-foreground"
              onClick={() => {
                setValue("");
                setError(null);
                setStep("adult");
              }}
            >
              {t("pinForgot")}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
