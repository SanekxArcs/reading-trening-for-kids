import { useState } from "react";
import { Home } from "lucide-react";
import { Dialog } from "radix-ui";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";

/**
 * The way out, from the top of a screen that otherwise has none.
 *
 * Reading and answering both deliberately trap the child: the text cannot be
 * reached from the questions, and there is no going back to a question already
 * answered. That is right for the measurement and wrong for everything else —
 * a wrong text, a sibling's turn, or bedtime arriving all need a door.
 *
 * It asks first. One tap away from the exit is fine; one tap from losing a
 * round that has been going for four minutes is not, and a seven-year-old taps
 * everything at the top of a screen at least once.
 */
export function LeaveButton({
  onLeave,
  onOpenChange,
}: {
  onLeave: () => void;
  /** So that the reading clock does not run while the question is on screen. */
  onOpenChange?: (open: boolean) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  const change = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  return (
    <Dialog.Root open={open} onOpenChange={change}>
      <Dialog.Trigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("leave")}>
          <Home />
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-background/90" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-3xl border border-border bg-card px-6 py-8 text-center text-card-foreground shadow-xl outline-none"
        >
          <Dialog.Title className="font-display text-xl font-bold">
            {t("leaveQuestion")}
          </Dialog.Title>
          {/* Staying is the bigger, default button: the common reason to be
              looking at this dialog is having opened it by accident. */}
          <Button size="lg" className="text-lg" onClick={() => change(false)}>
            {t("leaveStay")}
          </Button>
          <Button variant="outline" onClick={onLeave}>
            {t("leaveYes")}
          </Button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
