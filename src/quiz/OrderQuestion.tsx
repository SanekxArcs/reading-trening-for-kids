import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { ORDER_SEPARATOR, shuffledItems, type Question } from "@/engine";

/**
 * Putting events back in order by tapping them, first to last.
 *
 * Tapping rather than dragging: a drag on a page that also scrolls is hard for
 * small hands and impossible from a keyboard. A second tap takes a number back.
 */
export function OrderQuestion({
  question,
  lang,
  onSubmit,
}: {
  question: Question;
  lang: string;
  onSubmit: (answer: string) => void;
}) {
  const { t } = useI18n();
  const [items] = useState(() => shuffledItems(question));
  const [picked, setPicked] = useState<readonly string[]>([]);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{t("orderHint")}</p>
      {items.map((item) => {
        const place = picked.indexOf(item) + 1;
        return (
          <button
            key={item}
            type="button"
            lang={lang}
            aria-pressed={place > 0}
            onClick={() =>
              setPicked(place > 0 ? picked.filter((other) => other !== item) : [...picked, item])
            }
            className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 p-3 text-left text-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
              place > 0 ? "border-primary bg-primary/10" : "border-border bg-background"
            }`}
          >
            <span
              className={`flex size-9 shrink-0 items-center justify-center rounded-full font-display font-bold ${
                place > 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
              }`}
            >
              {place > 0 ? place : "?"}
            </span>
            {item}
          </button>
        );
      })}
      <Button
        size="lg"
        className="text-lg"
        disabled={picked.length < items.length}
        onClick={() => onSubmit(picked.join(ORDER_SEPARATOR))}
      >
        {t("checkAnswer")}
      </Button>
    </div>
  );
}
