import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { NotFound } from "@/components/NotFound";
import { useI18n } from "@/i18n/useI18n";
import type { TranslationKey } from "@/i18n/translations";
import { deleteText, editText, getText } from "@/data/repositories";
import { PinGate } from "@/settings/PinGate";
import type { StoredText } from "@/engine";
import { LanguageChoice, TextFields } from "./TextFields.tsx";

/**
 * Correcting a text, or getting rid of it.
 *
 * Behind the PIN: a scanned page needs its mistakes fixed by somebody who can
 * see them, and deleting takes every result for the text along with it.
 */
export function EditTextScreen() {
  return (
    <PinGate>
      <EditBody />
    </PinGate>
  );
}

function EditBody() {
  const { t } = useI18n();
  const { textId } = useParams<{ textId: string }>();
  const [text, setText] = useState<StoredText | "missing" | null>(null);

  useEffect(() => {
    if (!textId) return;
    void getText(textId).then((loaded) => setText(loaded ?? "missing"));
  }, [textId]);

  if (!text) return null;
  if (text === "missing") return <NotFound />;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 p-4">
      <header className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon" aria-label={t("back")}>
          <Link to="/">
            <ArrowLeft />
          </Link>
        </Button>
        <h1 className="font-display text-2xl font-bold">{t("editTextTitle")}</h1>
      </header>
      <EditForm text={text} />
    </div>
  );
}

function EditForm({ text }: { text: StoredText }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [title, setTitle] = useState(text.title);
  const [body, setBody] = useState(text.body);
  const [lang, setLang] = useState(text.lang);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  const [saving, setSaving] = useState(false);

  const resets = body.trim() !== text.body || lang !== text.lang;

  const save = async () => {
    setSaving(true);
    const outcome = await editText(text.id, { title, body, lang });
    setSaving(false);
    if (outcome === "saved") navigate("/", { replace: true });
    else setErrorKey(outcome === "duplicate" ? "editDuplicate" : "saveFailed");
  };

  const remove = async () => {
    if (await deleteText(text.id)) navigate("/", { replace: true });
    else setErrorKey("saveFailed");
  };

  return (
    <>
      <Card>
        <CardContent className="flex flex-col gap-4">
          <TextFields title={title} body={body} onTitle={setTitle} onBody={setBody} />
          <div className="flex flex-col gap-2">
            <Label>{t("textLanguage")}</Label>
            <LanguageChoice value={lang} onChange={setLang} />
          </div>
          {resets && (
            <p className="rounded-2xl bg-muted p-3 text-sm" role="status">
              {t("editResetsQuestions")}
            </p>
          )}
          {errorKey && (
            <p className="text-sm text-wrong" role="alert">
              {t(errorKey)}
            </p>
          )}
          <Button
            size="lg"
            disabled={saving || body.trim().length === 0}
            onClick={() => void save()}
          >
            {t("save")}
          </Button>
        </CardContent>
      </Card>
      <ConfirmDelete
        label={t("deleteTextTitle")}
        warning={t("deleteTextWarning")}
        onConfirm={() => void remove()}
      />
    </>
  );
}
