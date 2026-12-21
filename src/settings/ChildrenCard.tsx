import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { useProfileName } from "@/components/ProfileSwitcher";
import { useI18n } from "@/i18n/useI18n";
import { deleteProfileData } from "@/data/repositories";
import {
  addProfile,
  AVATARS,
  MAIN_PROFILE,
  removeProfile,
  saveProfiles,
  useProfiles,
  type Profile,
} from "@/lib/profiles";

/** Who reads on this device: names, faces, and a separate history for each. */
export function ChildrenCard() {
  const { t } = useI18n();
  const { profiles } = useProfiles();
  const nameOf = useProfileName();
  const [failed, setFailed] = useState(false);

  const edit = (id: string, patch: Partial<Profile>) =>
    saveProfiles(profiles.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const remove = async (id: string) => {
    // The history first: a child gone from the list with their rounds still
    // stored could never be deleted afterwards.
    const ok = await deleteProfileData(id);
    setFailed(!ok);
    if (ok) removeProfile(id);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("children")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <p className="text-sm text-muted-foreground">{t("childrenHelp")}</p>

        {profiles.map((profile) => (
          <div key={profile.id} className="flex flex-col gap-3 rounded-2xl bg-muted p-3">
            <Input
              className="h-12 bg-background"
              value={profile.name}
              maxLength={24}
              placeholder={nameOf(profile)}
              aria-label={`${t("childName")}: ${nameOf(profile)}`}
              onChange={(event) => edit(profile.id, { name: event.target.value })}
            />
            <div className="flex flex-wrap gap-1" role="group" aria-label={nameOf(profile)}>
              {AVATARS.map((avatar) => (
                <button
                  key={avatar}
                  type="button"
                  aria-pressed={avatar === profile.avatar}
                  aria-label={avatar}
                  onClick={() => edit(profile.id, { avatar })}
                  className={`flex size-11 items-center justify-center rounded-2xl text-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
                    avatar === profile.avatar ? "bg-primary/20 ring-2 ring-primary" : ""
                  }`}
                >
                  {avatar}
                </button>
              ))}
            </div>
            {/* The first child holds everything from before there were
                profiles, and an app needs at least one reader. */}
            {profile.id !== MAIN_PROFILE && (
              <ConfirmDelete
                label={t("delete")}
                warning={t("childDeleteWarning", { answer: nameOf(profile) })}
                onConfirm={() => void remove(profile.id)}
              />
            )}
          </div>
        ))}

        {failed && (
          <p className="text-sm text-wrong" role="alert">
            {t("saveFailed")}
          </p>
        )}

        {profiles.length < AVATARS.length && (
          <Button variant="outline" onClick={() => addProfile()}>
            <Plus />
            {t("childAdd")}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
