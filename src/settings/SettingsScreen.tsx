import { Link } from "react-router-dom";
import { ArrowLeft, TabletSmartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useI18n } from "@/i18n/useI18n";
import { AppShell } from "@/components/AppShell";
import { LANG_LABELS, LANGS, type TranslationKey } from "@/i18n/translations";
import { canLink } from "@/family/sync";
import { useTheme, type Theme } from "@/lib/useTheme";
import { isSpeechSupported } from "@/voice/useSpeech";
import { useSettings } from "./useSettings.ts";
import { ApiKeyCard } from "./ApiKeyCard.tsx";
import { BackupCard } from "./BackupCard.tsx";
import { ChildrenCard } from "./ChildrenCard.tsx";
import { PinCard } from "./PinCard.tsx";
import { UsageCard } from "./UsageCard.tsx";
import { PinGate } from "./PinGate.tsx";
import { CHILD_LEVELS, LEVEL_KEYS } from "./levelLabels.ts";

const THEMES: readonly Theme[] = ["light", "dark", "system"];
const THEME_LABELS: Record<Theme, TranslationKey> = {
  light: "themeLight",
  dark: "themeDark",
  system: "themeSystem",
};
const THEME_ICONS: Record<Theme, string> = { light: "☀️", dark: "🌙", system: "💻" };

/**
 * Settings, behind the parent PIN.
 *
 * Everything here belongs to a grown-up: who reads, at what level and towards
 * what goal, the API key, and the only copy of the family's data.
 */
export function SettingsScreen() {
  // Everything below belongs to the parent, starting with the API key.
  return (
    <PinGate>
      <SettingsBody />
    </PinGate>
  );
}

function SettingsBody() {
  const { t, lang, setLang } = useI18n();
  const { theme, setTheme } = useTheme();
  const { settings, update } = useSettings();

  return (
    <AppShell>
      <header className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon" aria-label={t("back")}>
          <Link to="/">
            <ArrowLeft />
          </Link>
        </Button>
        <h1 className="font-display text-2xl font-bold">{t("settings")}</h1>
      </header>

      {canLink && (
        <Card>
          <CardHeader>
            <CardTitle>{t("familyTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-start gap-4">
            <p className="text-sm text-muted-foreground">{t("familyIntro")}</p>
            <Button asChild variant="outline">
              <Link to="/family">
                <TabletSmartphone />
                {t("familyOpen")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <ChildrenCard />

      <Card>
        <CardHeader>
          <CardTitle>{t("childLevel")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {CHILD_LEVELS.map((level) => (
            <Button
              key={level}
              variant={level === settings.level ? "default" : "outline"}
              aria-pressed={level === settings.level}
              onClick={() => update({ level })}
            >
              {t(LEVEL_KEYS[level])}
            </Button>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("readingMode")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button
            variant={settings.readingMode === "silent" ? "default" : "outline"}
            aria-pressed={settings.readingMode === "silent"}
            onClick={() => update({ readingMode: "silent" })}
          >
            {t("readingModeSilent")}
          </Button>
          <Button
            variant={settings.readingMode === "aloud" ? "default" : "outline"}
            aria-pressed={settings.readingMode === "aloud"}
            onClick={() => update({ readingMode: "aloud" })}
          >
            {t("readingModeAloud")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("answerMode")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button
            variant={settings.answerMode === "choice" ? "default" : "outline"}
            aria-pressed={settings.answerMode === "choice"}
            onClick={() => update({ answerMode: "choice" })}
          >
            {t("answerModeChoice")}
          </Button>
          <Button
            variant={settings.answerMode === "type" ? "default" : "outline"}
            aria-pressed={settings.answerMode === "type"}
            onClick={() => update({ answerMode: "type" })}
          >
            {t("answerModeType")}
          </Button>
          {/* Offered only where the browser can actually do it. Hiding it beats
              a button that does nothing on the one tablet the child uses. */}
          {isSpeechSupported() && (
            <Button
              variant={settings.answerMode === "voice" ? "default" : "outline"}
              aria-pressed={settings.answerMode === "voice"}
              onClick={() => update({ answerMode: "voice" })}
            >
              {t("answerModeVoice")}
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-6">
          <ToggleRow
            id="goal"
            label={t("goalTitle")}
            checked={settings.goalEnabled}
            onChange={(goalEnabled) => update({ goalEnabled })}
          />
          {settings.goalEnabled && (
            <div className="flex flex-col gap-3">
              <SliderRow
                label={t("goalTitle")}
                shown={t("goalShare", { count: settings.goalPercent })}
                value={settings.goalPercent}
                min={20}
                max={100}
                step={5}
                onChange={(goalPercent) => update({ goalPercent })}
              />
              <p className="text-sm text-muted-foreground">{t("goalHelp")}</p>
            </div>
          )}
          <SliderRow
            label={t("maxQuestionsTitle")}
            shown={String(settings.maxQuestions)}
            value={settings.maxQuestions}
            min={3}
            max={30}
            step={1}
            onChange={(maxQuestions) => update({ maxQuestions })}
          />
          <SliderRow
            label={t("textSize")}
            shown={`${Math.round(settings.fontScale * 100)}%`}
            value={settings.fontScale}
            min={0.875}
            max={3}
            step={0.125}
            onChange={(fontScale) => update({ fontScale })}
          />
          <SliderRow
            label={t("lineSpacing")}
            shown={settings.lineHeight.toFixed(1)}
            value={settings.lineHeight}
            min={1.2}
            max={3}
            step={0.1}
            onChange={(lineHeight) => update({ lineHeight })}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4">
          <ToggleRow
            id="warmup"
            label={t("warmup")}
            checked={settings.warmupEnabled}
            onChange={(warmupEnabled) => update({ warmupEnabled })}
          />
          <ToggleRow
            id="review"
            label={t("reviewQuestions")}
            checked={settings.reviewQuestions}
            onChange={(reviewQuestions) => update({ reviewQuestions })}
          />
          <ToggleRow
            id="sound"
            label={t("sound")}
            checked={settings.soundEnabled}
            onChange={(soundEnabled) => update({ soundEnabled })}
          />
          <ToggleRow
            id="dyslexic"
            label={t("dyslexicFont")}
            checked={settings.dyslexicFont}
            onChange={(dyslexicFont) => update({ dyslexicFont })}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("interfaceLanguage")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {LANGS.map((code) => (
            <Button
              key={code}
              variant={code === lang ? "default" : "outline"}
              aria-pressed={code === lang}
              onClick={() => setLang(code)}
            >
              {LANG_LABELS[code]}
            </Button>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("themeTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {THEMES.map((option) => (
            <Button
              key={option}
              variant={option === theme ? "default" : "outline"}
              aria-pressed={option === theme}
              onClick={() => setTheme(option)}
            >
              <span aria-hidden>{THEME_ICONS[option]}</span>
              {t(THEME_LABELS[option])}
            </Button>
          ))}
        </CardContent>
      </Card>

      <ApiKeyCard />
      <UsageCard />
      <BackupCard />
      <PinCard />
    </AppShell>
  );
}

function SliderRow({
  label,
  shown,
  value,
  onChange,
  ...range
}: {
  label: string;
  /** The value as a person would say it. */
  shown: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4 text-sm font-medium">
        <span>{label}</span>
        <span className="tabular-nums">{shown}</span>
      </div>
      <Slider
        {...range}
        label={label}
        value={[value]}
        onValueChange={([next]) => next !== undefined && onChange(next)}
      />
    </div>
  );
}

function ToggleRow({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <Label htmlFor={id} className="flex-1 cursor-pointer">
        {label}
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
