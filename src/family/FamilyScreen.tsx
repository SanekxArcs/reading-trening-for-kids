import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle2, ChevronRight, Loader2, QrCode as QrIcon } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { ModeChoice } from "@/components/ModeChoice";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n/useI18n";
import type { TranslationKey } from "@/i18n/translations";
import type { StoredResult } from "@/data/db";
import { displayPercent, displayRate } from "@/engine";
import { PinGate } from "@/settings/PinGate";
import { familyLink, formatCode, parseFamilyCode } from "./code.ts";
import { useFamilyLink, type FamilyLink, type FamilyRole } from "./link.ts";
import { judged, withdrawLesson } from "./messages.ts";
import { QrCode } from "./QrCode.tsx";
import { resultMetrics } from "./resultMetrics.ts";
import {
  canLink,
  createFamily,
  eraseFamily,
  joinFamily,
  unlink,
  useSyncStatus,
  type LinkOutcome,
} from "./sync.ts";
import { useLessons, useRemoteChildren, useResults, useWaiting } from "./useFamily.ts";

/**
 * The phone and the tablet: linking them, what was given to read, and how it
 * went. The parent's page, so it is behind the PIN on both devices.
 */
export function FamilyScreen() {
  return (
    <PinGate>
      <FamilyBody />
    </PinGate>
  );
}

function FamilyBody() {
  const { t } = useI18n();
  const link = useFamilyLink();

  return (
    <AppShell>
      <header className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon" aria-label={t("back")}>
          <Link to="/">
            <ArrowLeft />
          </Link>
        </Button>
        <h1 className="font-display text-2xl font-bold">{t("familyTitle")}</h1>
      </header>

      {!canLink ? (
        <p className="text-muted-foreground">{t("familyUnavailable")}</p>
      ) : link ? (
        <Linked link={link} />
      ) : (
        <LinkForm />
      )}
    </AppShell>
  );
}

const PROBLEM: Record<Exclude<LinkOutcome, "linked">, TranslationKey> = {
  "unknown-code": "familyCodeUnknown",
  failed: "familyFailed",
};

function LinkForm() {
  const { t } = useI18n();
  const { hash, pathname } = useLocation();
  const navigate = useNavigate();
  // A scanned QR code opens this page with the code already in the address.
  const [scanned] = useState(() => parseFamilyCode(hash));
  const [role, setRole] = useState<FamilyRole | null>(null);
  const [typed, setTyped] = useState(() => (scanned ? formatCode(scanned) : ""));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<TranslationKey | null>(null);

  // The code is a secret; it has no business in the history or the address bar.
  useEffect(() => {
    if (hash) navigate(pathname, { replace: true });
  }, [hash, pathname, navigate]);

  const attempt = async (run: () => Promise<LinkOutcome>) => {
    setBusy(true);
    setProblem(null);
    const outcome = await run();
    // Linked: this form is gone by now, replaced by what the link brings.
    if (outcome === "linked") return;
    setBusy(false);
    setProblem(PROBLEM[outcome]);
  };

  const join = (event: FormEvent) => {
    event.preventDefault();
    if (!role) return;
    const code = parseFamilyCode(typed);
    if (code) void attempt(() => joinFamily(code, role));
    else setProblem("familyCodeBad");
  };

  return (
    <>
      <p>{t("familyIntro")}</p>
      <p className="text-sm text-muted-foreground">{t("familyPrivacy")}</p>

      <Card>
        <CardHeader>
          <CardTitle>{t("familyThisDevice")}</CardTitle>
        </CardHeader>
        <CardContent className="flex justify-start">
          <ModeChoice<FamilyRole | "">
            label={t("familyThisDevice")}
            size="lg"
            value={role ?? ""}
            onChange={(id) => id && setRole(id)}
            options={[
              { id: "parent", label: t("familyRoleParent") },
              { id: "child", label: t("familyRoleChild") },
            ]}
          />
        </CardContent>
      </Card>

      {role && (
        <>
          {!scanned && (
            <Card>
              <CardHeader>
                <CardTitle>{t("familyCreate")}</CardTitle>
              </CardHeader>
              <CardContent>
                <Button disabled={busy} onClick={() => void attempt(() => createFamily(role))}>
                  {busy ? <Loader2 className="animate-spin" /> : <QrIcon />}
                  {t("familyCreateButton")}
                </Button>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>{t("familyJoin")}</CardTitle>
            </CardHeader>
            <CardContent>
              <form className="flex flex-col gap-3" onSubmit={join}>
                <Label htmlFor="family-code">{t("familyCode")}</Label>
                <Input
                  id="family-code"
                  className="h-14 font-mono text-lg uppercase"
                  value={typed}
                  maxLength={200}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  onChange={(event) => {
                    setTyped(event.target.value);
                    setProblem(null);
                  }}
                />
                <Button type="submit" size="lg" disabled={busy || typed.trim() === ""}>
                  {busy && <Loader2 className="animate-spin" />}
                  {t("familyJoinButton")}
                </Button>
              </form>
            </CardContent>
          </Card>
        </>
      )}

      {problem && (
        <p className="text-sm text-wrong" role="alert">
          {t(problem)}
        </p>
      )}
    </>
  );
}

function Linked({ link }: { link: FamilyLink }) {
  const { t } = useI18n();
  const status = useSyncStatus();
  const waiting = useWaiting() ?? 0;
  const children = useRemoteChildren();
  // A phone with no tablet yet has one thing to do, so the code is open.
  const [asked, setAsked] = useState<boolean | null>(null);
  const showCode = asked ?? (link.role === "parent" && children?.length === 0);

  return (
    <>
      <p className="flex flex-wrap items-center gap-x-2 text-muted-foreground" role="status">
        {status === "ready" ? (
          <CheckCircle2 className="size-5 text-correct" aria-hidden />
        ) : (
          status === "connecting" && <Loader2 className="size-5 animate-spin" aria-hidden />
        )}
        {t(
          status === "ready"
            ? "familyReady"
            : status === "gone"
              ? "familyGone"
              : "familyConnecting",
        )}
        {" · "}
        {t(link.role === "parent" ? "familyRoleParent" : "familyRoleChild")}
        {waiting > 0 && status !== "gone" && (
          <span>· {t("familyWaiting", { count: waiting })}</span>
        )}
      </p>

      {link.role === "parent" && (
        <>
          <Results />
          <Lessons />
        </>
      )}
      {link.role === "child" && <p>{t("familyChildHelp")}</p>}

      <Card>
        <CardHeader>
          <CardTitle>{t("familyOther")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-start gap-4">
          {showCode ? (
            <>
              <p className="text-sm text-muted-foreground">{t("familyOtherHow")}</p>
              <QrCode
                value={familyLink(window.location.origin, link.code)}
                label={t("familyCode")}
              />
              <p className="font-mono text-lg font-bold break-all select-all">
                {formatCode(link.code)}
              </p>
              <p className="text-sm text-muted-foreground">{t("familyCodeSecret")}</p>
              <Button variant="outline" onClick={() => setAsked(false)}>
                {t("familyHideCode")}
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setAsked(true)}>
              <QrIcon />
              {t("familyShowCode")}
            </Button>
          )}
        </CardContent>
      </Card>

      <Leave role={link.role} />
    </>
  );
}

function Leave({ role }: { role: FamilyRole }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <ConfirmDelete
        label={t("familyUnlink")}
        warning={t("familyUnlinkWarning")}
        onConfirm={() => void unlink().catch(() => setFailed(true))}
      />
      {role === "parent" && (
        <ConfirmDelete
          label={t("familyErase")}
          warning={t("familyEraseWarning")}
          onConfirm={() => void eraseFamily().then((ok) => setFailed(!ok))}
        />
      )}
      {failed && (
        <p className="text-sm text-wrong" role="alert">
          {t("familyFailed")}
        </p>
      )}
    </div>
  );
}

function Results() {
  const { t } = useI18n();
  const results = useResults();
  if (!results) return null;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="family-results">
      <h2 id="family-results" className="font-display text-xl font-bold">
        {t("familyResults")}
      </h2>
      {results.length === 0 ? (
        <p className="text-muted-foreground">{t("familyResultsEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {results.map((result) => (
            <li key={result.id}>
              <ResultRow result={result} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ResultRow({ result }: { result: StoredResult }) {
  const { t, lang } = useI18n();
  const metrics = resultMetrics(result);
  const percent = displayPercent(metrics.comprehension.score);
  const open = judged(result).filter((answer) => answer.verdict === "unsure").length;

  return (
    <Link
      to={`/family/result/${result.id}`}
      className="flex items-center gap-3 rounded-3xl border border-border bg-card p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="text-2xl" aria-hidden>
        {result.child.avatar}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="line-clamp-2 font-display font-semibold">{result.title}</span>
        <span className="text-sm text-muted-foreground">
          {result.child.name && `${result.child.name} · `}
          {new Date(result.finishedAt).toLocaleString(lang, {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}
          {metrics.speedCounts &&
            ` · ${t("wordsPerMinute", { count: displayRate(metrics.wordsPerMinute) })}`}
        </span>
        {(open > 0 || !result.seen) && (
          <span className="flex flex-wrap gap-1.5 text-xs font-semibold">
            {!result.seen && (
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-primary">
                {t("familyNew")}
              </span>
            )}
            {open > 0 && (
              <span className="rounded-full bg-combo/12 px-2.5 py-1 text-combo">
                {t("familyToCheck", { count: open })}
              </span>
            )}
          </span>
        )}
      </span>
      <span className="font-display text-xl font-bold tabular-nums">
        {percent === null ? "—" : `${percent}%`}
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

function Lessons() {
  const { t } = useI18n();
  const lessons = useLessons();
  const children = useRemoteChildren();
  if (!lessons || !children) return null;

  // What has been read is in the results above; here is what has not.
  const open = lessons.filter((lesson) => lesson.sessionId === null);

  return (
    <section className="flex flex-col gap-3" aria-labelledby="family-lessons">
      <h2 id="family-lessons" className="font-display text-xl font-bold">
        {t("familyLessons")}
      </h2>
      {open.length === 0 && <p className="text-muted-foreground">{t("familyLessonsEmpty")}</p>}
      <ul className="flex flex-col gap-2">
        {open.map((lesson) => {
          const child = children.find((item) => item.key === lesson.childKey);
          return (
            <li
              key={lesson.id}
              className="flex flex-wrap items-center gap-3 rounded-3xl border border-border bg-card p-4"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="line-clamp-2 font-display font-semibold">{lesson.title}</span>
                <span className="text-sm text-muted-foreground">
                  {child && `${[child.avatar, child.name].filter(Boolean).join(" ")} · `}
                  {t(lesson.receivedAt === null ? "familyOnWay" : "familyArrived")}
                </span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                aria-label={`${t("familyTakeBack")}: ${lesson.title}`}
                onClick={() => void withdrawLesson(lesson.id).catch(() => {})}
              >
                {t("familyTakeBack")}
              </Button>
            </li>
          );
        })}
      </ul>
      <Button asChild variant="outline" className="self-start">
        <Link to="/">{t("familyPickText")}</Link>
      </Button>
    </section>
  );
}
