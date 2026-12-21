import { Check } from "lucide-react";
import { Popover } from "radix-ui";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { switchProfile, useProfiles, type Profile } from "@/lib/profiles";

/** A name for a child nobody has named yet. */
export function useProfileName(): (profile: Profile) => string {
  const { t } = useI18n();
  const { profiles } = useProfiles();
  return (profile) =>
    profile.name.trim() ||
    t("childUnnamed", { count: profiles.findIndex((item) => item.id === profile.id) + 1 });
}

/**
 * Who is reading tonight.
 *
 * Not behind the PIN: it is the child's own first tap of the evening, and the
 * worst it can do is count a round for a sibling. With one child there is
 * nothing to choose, so there is no button.
 */
export function ProfileSwitcher() {
  const { t } = useI18n();
  const { profiles, active } = useProfiles();
  const nameOf = useProfileName();
  if (profiles.length < 2) return null;

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="outline" size="lg" className="max-w-44 px-3">
          <span className="text-2xl" aria-hidden>
            {active.avatar}
          </span>
          <span className="truncate">{nameOf(active)}</span>
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-40 flex w-64 flex-col gap-2 rounded-3xl border border-border bg-popover p-4 text-popover-foreground shadow-xl outline-none"
        >
          <p className="font-display font-bold">{t("whoReads")}</p>
          {profiles.map((profile) => (
            <Button
              key={profile.id}
              size="lg"
              variant={profile.id === active.id ? "default" : "outline"}
              aria-pressed={profile.id === active.id}
              className="justify-start px-4"
              onClick={() => switchProfile(profile.id)}
            >
              <span className="text-2xl" aria-hidden>
                {profile.avatar}
              </span>
              <span className="min-w-0 flex-1 truncate text-left">{nameOf(profile)}</span>
              {profile.id === active.id && <Check />}
            </Button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
