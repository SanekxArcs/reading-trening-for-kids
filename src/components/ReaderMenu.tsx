import type { ReactNode } from "react";
import { Highlighter, Minus, Plus, Volume2, VolumeX } from "lucide-react";
import { Popover } from "radix-ui";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import type { ReadingSettings } from "@/engine";

const SIZE_STEP = 0.125;
const LINE_STEP = 0.2;

/**
 * Everything about how the text looks and sounds, behind one "Aa".
 *
 * These get changed mid-evening, on the page they affect, so they cannot live
 * behind the PIN. But laid out in a row they were seven small buttons above
 * the text, and the two that matter in a hurry — home and pause — were lost
 * among them.
 */
export function ReaderMenu({
  settings,
  update,
  pen,
}: {
  settings: ReadingSettings;
  update: (patch: Partial<ReadingSettings>) => void;
  /** The finger-under-the-line, only where there is a text to follow. */
  pen?: { on: boolean; toggle: () => void };
}) {
  const { t } = useI18n();

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("readerMenu")}>
          <span className="font-display text-xl font-bold" aria-hidden>
            Aa
          </span>
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          aria-label={t("readerMenu")}
          className="z-40 flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-3 rounded-3xl border border-border bg-popover p-4 text-popover-foreground shadow-xl outline-none"
        >
          <Stepper
            label={t("textSize")}
            onLess={() => update({ fontScale: settings.fontScale - SIZE_STEP })}
            onMore={() => update({ fontScale: settings.fontScale + SIZE_STEP })}
          />
          <Stepper
            label={t("lineSpacing")}
            onLess={() => update({ lineHeight: settings.lineHeight - LINE_STEP })}
            onMore={() => update({ lineHeight: settings.lineHeight + LINE_STEP })}
          />
          <Toggle
            on={settings.dyslexicFont}
            onClick={() => update({ dyslexicFont: !settings.dyslexicFont })}
            icon={
              <span className="font-display tracking-widest" aria-hidden>
                Aa
              </span>
            }
            label={t("dyslexicFont")}
          />
          {pen && (
            <Popover.Close asChild>
              <Toggle on={pen.on} onClick={pen.toggle} icon={<Highlighter />} label={t("draw")} />
            </Popover.Close>
          )}
          <Toggle
            on={settings.soundEnabled}
            onClick={() => update({ soundEnabled: !settings.soundEnabled })}
            icon={settings.soundEnabled ? <Volume2 /> : <VolumeX />}
            label={t("sound")}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Stepper({
  label,
  onLess,
  onMore,
}: {
  label: string;
  onLess: () => void;
  onMore: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <span className="flex-1 text-sm font-semibold">{label}</span>
      <Button
        variant="outline"
        size="icon"
        aria-label={`${label}: ${t("smaller")}`}
        onClick={onLess}
      >
        <Minus />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label={`${label}: ${t("larger")}`}
        onClick={onMore}
      >
        <Plus />
      </Button>
    </div>
  );
}

function Toggle({
  on,
  onClick,
  icon,
  label,
  ...rest
}: {
  on: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <Button
      {...rest}
      variant={on ? "default" : "outline"}
      aria-pressed={on}
      onClick={onClick}
      className="h-14 w-full justify-start gap-3 text-left whitespace-normal"
    >
      {icon}
      {label}
    </Button>
  );
}
