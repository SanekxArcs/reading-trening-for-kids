import { useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/useI18n";
import { setPin } from "./pin.ts";

/** A new PIN, from inside: whoever is here has already got past the old one. */
export function PinCard() {
  const { t } = useI18n();
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    await setPin(value);
    setValue("");
    setSaved(true);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("pin")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="flex gap-2" onSubmit={(event) => void submit(event)}>
          <Input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            className="h-12"
            placeholder={t("pinCreate")}
            aria-label={t("pinCreate")}
            value={value}
            onChange={(event) => {
              setValue(event.target.value.replace(/\D/g, "").slice(0, 8));
              setSaved(false);
            }}
          />
          <Button type="submit" disabled={value.length < 4}>
            {t("save")}
          </Button>
        </form>
        <p className="flex min-h-6 items-center gap-1 pt-1 text-sm text-correct" role="status">
          {saved && (
            <>
              <Check className="size-4" aria-hidden />
              {t("pinSaved")}
            </>
          )}
        </p>
      </CardContent>
    </Card>
  );
}
