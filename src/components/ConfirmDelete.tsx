import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";

/** Two taps to lose something for good, with what will be lost said in between. */
export function ConfirmDelete({
  label,
  warning,
  onConfirm,
}: {
  label: string;
  warning: string;
  onConfirm: () => void;
}) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <Button
        variant="ghost"
        className="self-start text-destructive"
        onClick={() => setAsking(true)}
      >
        <Trash2 />
        {label}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-destructive/50 p-4" role="alert">
      <p className="text-sm">{warning}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setAsking(false)}>
          {t("cancel")}
        </Button>
        <Button variant="destructive" onClick={onConfirm}>
          {t("deleteForever")}
        </Button>
      </div>
    </div>
  );
}
