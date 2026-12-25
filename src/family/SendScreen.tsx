import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, Keyboard, ListChecks, Mic, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ModeChoice } from "@/components/ModeChoice";
import { NotFound } from "@/components/NotFound";
import { useI18n } from "@/i18n/useI18n";
import { getText } from "@/data/repositories";
import type { ReadingSettings, StoredText } from "@/engine";
import { PinGate } from "@/settings/PinGate";
import { LEVEL_KEYS } from "@/settings/levelLabels";
import { useSettings } from "@/settings/useSettings";
import { lessonPack } from "@/share/lessonPack";
import type { Pack } from "@/share/pack";
import { useFamilyLink } from "./link.ts";
import { sendLesson } from "./messages.ts";
import { useRemoteChildren } from "./useFamily.ts";

/** Giving a text to a child to read: who, and how they read and answer it. */
export function SendScreen() {
  const link = useFamilyLink();
  if (link?.role !== "parent") return <Navigate to="/family" replace />;
  return (
    <PinGate>
      <SendBody />
    </PinGate>
  );
}

function SendBody() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { textId } = useParams<{ textId: string }>();
  const { settings } = useSettings();
  const children = useRemoteChildren();

  const [text, setText] = useState<StoredText | "missing" | null>(null);
  const [pack, setPack] = useState<Pack | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [readingMode, setReadingMode] = useState(settings.readingMode);
  const [answerMode, setAnswerMode] = useState<ReadingSettings["answerMode"]>(settings.answerMode);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!textId) return;
    void (async () => {
      const loaded = await getText(textId);
      if (loaded) setPack(await lessonPack(loaded, settings));
      setText(loaded ?? "missing");
    })();
  }, [textId, settings]);

  if (text === "missing") return <NotFound />;
  if (!text || !children) return null;

  const child = picked ?? children[0]?.key ?? null;

  const send = async () => {
    if (!pack) return;
    setSending(true);
    setFailed(false);
    try {
      await sendLesson({
        textId: text.id,
        childKey: child,
        pack: { ...pack, settings: { ...pack.settings, readingMode, answerMode } },
      });
      navigate("/family", { replace: true });
    } catch {
      setSending(false);
      setFailed(true);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 p-4">
      <header className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon" aria-label={t("back")}>
          <Link to="/">
            <ArrowLeft />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="truncate font-display text-2xl font-bold">{t("sendTitle")}</h1>
          <p className="truncate text-sm text-muted-foreground">{text.title}</p>
        </div>
      </header>

      <Card>
        <CardContent className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">
            {t("wordsCount", { count: text.wordCount })}
            {pack && (
              <>
                {" · "}
                {t("shareQuestionCount", { count: pack.questions.length })}
                {" · "}
                {t(LEVEL_KEYS[pack.settings.level])}
              </>
            )}
          </p>
          {!pack && <p>{t("sendNoQuestions")}</p>}
          <Button asChild variant={pack ? "outline" : "default"}>
            <Link to={`/review/${text.id}`}>
              <ListChecks />
              {t(pack ? "sendCheckQuestions" : "sendPrepare")}
            </Link>
          </Button>
        </CardContent>
      </Card>

      {pack && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{t("sendWho")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {children.length === 0 && (
                <p className="text-sm text-muted-foreground">{t("sendNoTablet")}</p>
              )}
              {children.map((item, index) => (
                <Button
                  key={item.key}
                  variant={item.key === child ? "default" : "outline"}
                  aria-pressed={item.key === child}
                  onClick={() => setPicked(item.key)}
                >
                  <span aria-hidden>{item.avatar}</span>
                  {item.name.trim() || t("childUnnamed", { count: index + 1 })}
                </Button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("sendHow")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-start gap-4">
              <ModeChoice
                label={t("readingMode")}
                value={readingMode}
                onChange={setReadingMode}
                options={[
                  { id: "silent", label: t("readingModeSilent"), icon: <BookOpen /> },
                  { id: "aloud", label: t("readingModeAloud"), icon: <Mic /> },
                ]}
              />
              {readingMode === "aloud" && (
                <p className="text-sm text-muted-foreground">{t("sendAloudHint")}</p>
              )}
              <ModeChoice
                label={t("answerMode")}
                value={answerMode}
                onChange={setAnswerMode}
                options={[
                  { id: "choice", label: t("answerModeChoice"), icon: <ListChecks /> },
                  { id: "type", label: t("answerModeType"), icon: <Keyboard /> },
                  { id: "voice", label: t("answerModeVoice"), icon: <Mic /> },
                ]}
              />
            </CardContent>
          </Card>

          {failed && (
            <p className="text-sm text-wrong" role="alert">
              {t("saveFailed")}
            </p>
          )}

          <Button
            size="lg"
            className="mt-auto h-14 text-lg"
            disabled={sending}
            onClick={() => void send()}
          >
            <Send />
            {t("sendButton")}
          </Button>
        </>
      )}
    </div>
  );
}
