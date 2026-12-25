import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft } from "lucide-react";
import { AnswerList } from "@/components/AnswerList";
import { NotFound } from "@/components/NotFound";
import { Stat } from "@/components/Stat";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { safeRead } from "@/data/db";
import { getResult, updateResult } from "@/data/family";
import { displayPercent, displayRate } from "@/engine";
import { PinGate } from "@/settings/PinGate";
import { giveVerdict, judged } from "./messages.ts";
import { resultMetrics } from "./resultMetrics.ts";

/** One round from the tablet, on the parent's phone. */
export function FamilyResultScreen() {
  return (
    <PinGate>
      <ResultBody />
    </PinGate>
  );
}

function ResultBody() {
  const { t, lang } = useI18n();
  const { sessionId = "" } = useParams<{ sessionId: string }>();
  const result = useLiveQuery(
    () => safeRead(async () => (await getResult(sessionId)) ?? "missing", "missing" as const),
    [sessionId],
  );

  const unseen = result !== undefined && result !== "missing" && !result.seen;
  useEffect(() => {
    if (unseen) void updateResult(sessionId, { seen: true }).catch(() => {});
  }, [unseen, sessionId]);

  if (!result) return null;
  if (result === "missing") return <NotFound />;

  const { session, child } = result;
  const metrics = resultMetrics(result);
  const percent = displayPercent(metrics.comprehension.score);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-5 p-4">
      <header className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon" aria-label={t("back")}>
          <Link to="/family">
            <ArrowLeft />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold" lang={result.lang}>
            {result.title}
          </h1>
          <p className="text-sm text-muted-foreground">
            {[child.avatar, child.name].filter(Boolean).join(" ")}{" "}
            {new Date(result.finishedAt).toLocaleString(lang, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </p>
        </div>
      </header>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label={t("comprehension")} value={percent === null ? "—" : `${percent}%`} highlight />
        <Stat
          label={t("speed")}
          value={metrics.speedCounts ? String(displayRate(metrics.wordsPerMinute)) : "—"}
          unit={metrics.speedCounts ? t("wpmUnit") : undefined}
        />
        <Stat label={t("readingTime")} value={clock(session.readingMs)} />
      </div>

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

      {!metrics.speedCounts && (
        <p className="rounded-lg bg-muted p-3 text-center text-sm text-muted-foreground">
          {metrics.speed === "too_slow" ? t("readTooSlow") : t("readTooFast")}
        </p>
      )}

      <AnswerList
        answers={judged(result)}
        lang={result.lang}
        onSettle={(answerId, verdict) =>
          void giveVerdict(sessionId, answerId, verdict).catch((error: unknown) =>
            console.error("[read-master] verdict not saved", error),
          )
        }
      />
    </div>
  );
}

function clock(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
