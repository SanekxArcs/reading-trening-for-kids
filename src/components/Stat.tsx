import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";

/**
 * One headline number.
 *
 * The highlighted one is effective speed, and it is the only one tinted: it is
 * the number the whole app is built around, and three equally loud tiles say
 * nothing about which to look at.
 *
 * The unit sits under the number rather than beside it, because three tiles
 * share the width of a phone.
 */
export function Stat({
  label,
  value,
  unit,
  highlight,
}: {
  label: ReactNode;
  value: string;
  unit?: string | undefined;
  highlight?: boolean;
}) {
  return (
    <Card className={`min-w-0 py-0 ${highlight ? "border-primary/40 bg-primary/8" : ""}`}>
      <CardContent className="flex h-full flex-col items-center gap-1 px-1.5 py-4 text-center">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span
          className={`mt-auto font-display text-2xl font-bold tabular-nums ${highlight ? "text-primary" : ""}`}
        >
          {value}
        </span>
        {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
      </CardContent>
    </Card>
  );
}
