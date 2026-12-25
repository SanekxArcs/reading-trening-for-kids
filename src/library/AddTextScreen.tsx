import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Camera, ClipboardPaste, Sparkles, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n/useI18n";
import type { TranslationKey } from "@/i18n/translations";
import { saveText } from "@/data/repositories";
import { isAiConfigured } from "@/ai/service";
import { readLink } from "@/family/link";
import { useSettings } from "@/settings/useSettings";
import { ScanCard } from "./ScanCard.tsx";
import { StoryCard } from "./StoryCard.tsx";
import { LanguageChoice, TextFields } from "./TextFields.tsx";
import { defaultTextLang } from "./textLanguage.ts";
import { CHILD_LEVELS, LEVEL_KEYS } from "@/settings/levelLabels";
import {
  countWords,
  guessLanguage,
  splitSentences,
  type TextLang,
  type TextSource,
} from "@/engine";

type Way = "story" | "photo" | "paste";

const WAYS: readonly {
  id: Way;
  icon: LucideIcon;
  label: TranslationKey;
  hint: TranslationKey;
}[] = [
  { id: "story", icon: Sparkles, label: "makeStory", hint: "addStoryHint" },
  { id: "photo", icon: Camera, label: "photographPages", hint: "addPhotoHint" },
  { id: "paste", icon: ClipboardPaste, label: "pasteText", hint: "addPasteHint" },
];

/**
 * Choose where the text comes from, see what the app made of it, save it.
 *
 * One question first. All three ways used to be on one long page, starting
 * with an empty box, and the two that do the work for a parent were below it.
 *
 * The preview is not decoration. The sentence count is what every question will
 * be indexed against, and the detected language decides how answers get
 * stemmed — so both are shown before saving, and the language is editable,
 * because guessing it wrong means grading a child unfairly in a way nobody
 * would think to look for.
 */
export function AddTextScreen() {
  const { t, lang: uiLang } = useI18n();
  const navigate = useNavigate();
  const { settings, update } = useSettings();

  const [way, setWay] = useState<Way | null>(null);
  const [failed, setFailed] = useState(false);
  const [body, setBody] = useState("");
  const [title, setTitle] = useState("");
  const [lang, setLang] = useState<TextLang | null>(null);
  const [saving, setSaving] = useState(false);
  // Kept so the library can show where a text came from, and so a bad
  // transcription can be traced back to the photos rather than blamed on a
  // parent's typing.
  const [source, setSource] = useState<TextSource>("paste");

  // With nothing typed yet there is nothing to detect, so the interface
  // language is the best guess going — and it is the guess that decides what
  // language a made-up story is written in.
  const detected = useMemo(
    () => (body.trim() ? guessLanguage(body) : defaultTextLang(uiLang)),
    [body, uiLang],
  );
  const effectiveLang = lang ?? detected;

  const stats = useMemo(() => {
    const trimmed = body.trim();
    if (!trimmed) return null;
    return {
      words: countWords(trimmed),
      sentences: splitSentences(trimmed, effectiveLang).length,
    };
  }, [body, effectiveLang]);

  const save = async () => {
    setSaving(true);
    const text = await saveText({ body, title, lang: effectiveLang, source });
    setSaving(false);
    setFailed(!text);
    if (!text) return;

    /**
     * Straight on to the questions, while the grown-up is still here.
     *
     * This is the only moment they are guaranteed to be holding the device, and
     * with review on it is where the questions get made at all — so sending
     * them to the reading screen instead would mean the first round is always
     * practice questions, for no reason anybody could see.
     */
    const review = settings.reviewQuestions && isAiConfigured();
    // A linked phone prepares texts for the tablet; it does not read them itself.
    const next = readLink()?.role === "parent" ? "send" : "read";
    navigate(`/${review ? "review" : next}/${text.id}`, { replace: true });
  };

  if (way === null) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 p-4">
        <header className="flex items-center gap-2">
          <Button asChild variant="ghost" size="icon" aria-label={t("back")}>
            <Link to="/">
              <ArrowLeft />
            </Link>
          </Button>
          <h1 className="font-display text-2xl font-bold">{t("addText")}</h1>
        </header>
        <p className="text-lg">{t("addHow")}</p>
        <ul className="flex flex-col gap-3">
          {WAYS.map((option) => (
            <li key={option.id}>
              <button
                type="button"
                onClick={() => setWay(option.id)}
                className="flex w-full items-center gap-4 rounded-3xl border border-border/60 bg-card p-5 text-left shadow-sm transition-shadow outline-none hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
                  <option.icon className="size-8" aria-hidden />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="font-display text-lg font-bold">{t(option.label)}</span>
                  <span className="text-sm text-muted-foreground">{t(option.hint)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 p-4">
      <header className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label={t("back")} onClick={() => setWay(null)}>
          <ArrowLeft />
        </Button>
        <h1 className="font-display text-2xl font-bold">{t("addText")}</h1>
      </header>

      <Card>
        <CardContent className="flex flex-col gap-5">
          {/* Chosen here, with the text in front of them, because this is what
              the questions get written for: the same page is a fair challenge
              for one child and a wall for another, and a parent judging that
              is judging *this* text, not filling in a profile. */}
          <div className="flex flex-col gap-2">
            <Label>{t("childLevel")}</Label>
            <div className="flex flex-wrap gap-2">
              {CHILD_LEVELS.map((level) => (
                <Button
                  key={level}
                  size="sm"
                  variant={level === settings.level ? "default" : "outline"}
                  aria-pressed={level === settings.level}
                  onClick={() => update({ level })}
                >
                  {t(LEVEL_KEYS[level])}
                </Button>
              ))}
            </div>
          </div>

          {/* Always visible, never only once there is text: a scan and a
              made-up story are both produced *before* anything is in the box,
              and both follow this choice. */}
          <div className="flex flex-col gap-2">
            <Label>{t("textLanguage")}</Label>
            <LanguageChoice value={effectiveLang} onChange={setLang} />
          </div>
        </CardContent>
      </Card>

      {/* A story to read when there is no book to hand. It lands in the
          textarea like a scan does, so it is read before it is kept. */}
      {way === "story" && (
        <StoryCard
          lang={effectiveLang}
          onText={(story, storyTitle) => {
            setBody(story);
            if (!title) setTitle(storyTitle);
            setSource("generated");
          }}
        />
      )}

      {/* Transcription lands in the textarea below rather than being saved
          straight off: OCR is good, not perfect, and a garbled sentence becomes
          a question about something the child never read. */}
      {way === "photo" && (
        <ScanCard
          onText={(scanned) => {
            setBody((current) => (current ? `${current}\n\n${scanned}` : scanned));
            setSource("ocr");
          }}
        />
      )}

      {/* An empty box under a scanner is a second way in nobody asked for. */}
      {(way === "paste" || body) && (
        <Card>
          <CardHeader>
            <CardTitle>{t(way === "paste" ? "pasteText" : "editTextTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <TextFields title={title} body={body} onTitle={setTitle} onBody={setBody} />
            {stats && (
              <p className="text-sm text-muted-foreground">
                {t("wordsCount", { count: stats.words })} ·{" "}
                {t("sentencesCount", { count: stats.sentences })}
              </p>
            )}
            {failed && (
              <p className="text-sm text-wrong" role="alert">
                {t("saveFailed")}
              </p>
            )}
            <Button size="lg" disabled={!stats || saving} onClick={() => void save()}>
              {t("save")}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
