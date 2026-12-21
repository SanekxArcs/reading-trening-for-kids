import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/i18n/useI18n";
import type { TranslationKey } from "@/i18n/translations";
import { createBackup, readBackup, restoreBackup, type Backup } from "@/data/backup";

/** Everything on this device, out to a file and back. */
export function BackupCard() {
  const { t, lang } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<Backup | null>(null);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);

  const save = async () => {
    setErrorKey(null);
    try {
      const backup = await createBackup();
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(backup)], { type: "application/json" }),
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `chytayko-${new Date(backup.createdAt).toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setErrorKey("saveFailed");
    }
  };

  const open = async (file: File | undefined) => {
    if (!file) return;
    setErrorKey(null);
    let backup: Backup | null = null;
    try {
      backup = readBackup(JSON.parse(await file.text()));
    } catch {
      // Not JSON at all; the same answer as JSON that is something else.
    }
    setFound(backup);
    if (!backup) setErrorKey("backupBad");
  };

  const restore = async () => {
    if (!found) return;
    try {
      await restoreBackup(found);
      // Settings, language and the child are all read at startup.
      window.location.assign("/");
    } catch {
      setErrorKey("saveFailed");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("backup")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t("backupHelp")}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void save()}>
            <Download />
            {t("backupSave")}
          </Button>
          <Button variant="outline" onClick={() => input.current?.click()}>
            <Upload />
            {t("backupRestore")}
          </Button>
        </div>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label={t("backupRestore")}
          onChange={(event) => {
            void open(event.target.files?.[0]);
            event.target.value = "";
          }}
        />

        {found && (
          <div
            className="flex flex-col gap-3 rounded-2xl border border-destructive/50 p-4"
            role="alert"
          >
            <p className="text-sm">
              {t("backupWarning", {
                count: found.tables.texts.length,
                when: new Date(found.createdAt).toLocaleDateString(lang),
              })}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setFound(null)}>
                {t("cancel")}
              </Button>
              <Button variant="destructive" onClick={() => void restore()}>
                {t("backupRestore")}
              </Button>
            </div>
          </div>
        )}

        {errorKey && (
          <p className="text-sm text-wrong" role="alert">
            {t(errorKey)}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
