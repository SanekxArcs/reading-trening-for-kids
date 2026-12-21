import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";

/** A text or a round that has been deleted: say so, and offer the way back. */
export function NotFound() {
  const { t } = useI18n();
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-6 p-4 text-center">
      <Compass className="size-12 text-muted-foreground" aria-hidden />
      <p className="font-display text-xl font-bold">{t("notFound")}</p>
      <Button asChild size="lg">
        <Link to="/">{t("goHome")}</Link>
      </Button>
    </div>
  );
}
