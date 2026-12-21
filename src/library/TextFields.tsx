import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n/useI18n";
import { TEXT_LANGS, type TextLang } from "@/engine";
import { TEXT_LANG_NAMES } from "./textLanguage.ts";

/** The words and the name of a text: the same two fields when adding and when editing. */
export function TextFields({
  title,
  body,
  onTitle,
  onBody,
}: {
  title: string;
  body: string;
  onTitle: (title: string) => void;
  onBody: (body: string) => void;
}) {
  const { t } = useI18n();
  const id = useId();
  return (
    <>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-title`}>{t("textTitle")}</Label>
        <Input
          id={`${id}-title`}
          className="h-12"
          value={title}
          onChange={(event) => onTitle(event.target.value)}
          placeholder={t("textTitleHint")}
        />
      </div>
      <textarea
        value={body}
        onChange={(event) => onBody(event.target.value)}
        rows={12}
        className="w-full rounded-2xl border border-input bg-background p-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
        placeholder="…"
        aria-label={t("pasteText")}
      />
    </>
  );
}

/** Which language the text is in. It decides how every answer is graded. */
export function LanguageChoice({
  value,
  onChange,
}: {
  value: TextLang;
  onChange: (lang: TextLang) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t("textLanguage")}>
      {TEXT_LANGS.map((code) => (
        <Button
          key={code}
          size="sm"
          variant={code === value ? "default" : "outline"}
          aria-pressed={code === value}
          onClick={() => onChange(code)}
        >
          {TEXT_LANG_NAMES[code]}
        </Button>
      ))}
    </div>
  );
}
