import { useMemo, useSyncExternalStore } from "react";

/**
 * Who is reading.
 *
 * Texts and their questions belong to the family. Everything measured — rounds,
 * skills, the level, the reading settings — belongs to one child, because two
 * children averaged together describe neither of them.
 *
 * The first child keeps the storage keys the app used before there were
 * profiles, so an installed app wakes up with all of its history intact.
 */

export interface Profile {
  id: string;
  /** Empty until a grown-up fills it in; the avatar is enough to tell by. */
  name: string;
  avatar: string;
}

export const MAIN_PROFILE = "main";
export const AVATARS = ["🦊", "🐼", "🦉", "🐸", "🦄", "🐯", "🐢", "🐙"] as const;

const LIST_KEY = "read_master_profiles";
const ACTIVE_KEY = "read_master_active_profile";

const FIRST: Profile = { id: MAIN_PROFILE, name: "", avatar: AVATARS[0] };

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function set(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode: the profile just will not survive a reload.
  }
}

function parse(raw: string | null): Profile[] {
  try {
    const list = JSON.parse(raw ?? "[]") as unknown;
    const valid = (Array.isArray(list) ? list : []).filter(
      (item): item is Profile =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as Profile).id === "string" &&
        typeof (item as Profile).name === "string" &&
        typeof (item as Profile).avatar === "string",
    );
    return valid.length > 0 ? valid : [FIRST];
  } catch {
    return [FIRST];
  }
}

export const listProfiles = (): Profile[] => parse(get(LIST_KEY));

export function activeProfileId(): string {
  const profiles = listProfiles();
  const wanted = get(ACTIVE_KEY);
  return (profiles.find((profile) => profile.id === wanted) ?? (profiles[0] as Profile)).id;
}

/** The storage key holding this child's copy of a per-child value. */
export function profileKey(base: string, profileId = activeProfileId()): string {
  return profileId === MAIN_PROFILE ? base : `${base}:${profileId}`;
}

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export function switchProfile(id: string): void {
  set(ACTIVE_KEY, id);
  changed();
}

export function saveProfiles(profiles: readonly Profile[]): void {
  set(LIST_KEY, JSON.stringify(profiles));
  changed();
}

export function addProfile(): Profile {
  const profiles = listProfiles();
  const free = AVATARS.find((avatar) => !profiles.some((profile) => profile.avatar === avatar));
  const profile = { id: crypto.randomUUID(), name: "", avatar: free ?? AVATARS[0] };
  saveProfiles([...profiles, profile]);
  return profile;
}

/** Takes a child off the list, with their settings and level. */
export function removeProfile(id: string): void {
  if (id === MAIN_PROFILE) return;
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("read_master_") && key.endsWith(`:${id}`)) localStorage.removeItem(key);
    }
  } catch {
    // Private mode: there was nothing stored to remove.
  }
  saveProfiles(listProfiles().filter((profile) => profile.id !== id));
}

/** Calls back when a child is added, renamed, removed or picked. */
export function watchProfiles(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useProfiles(): { profiles: Profile[]; active: Profile } {
  const raw = useSyncExternalStore(watchProfiles, () => get(LIST_KEY));
  const activeId = useSyncExternalStore(watchProfiles, activeProfileId);
  return useMemo(() => {
    const profiles = parse(raw);
    const active = profiles.find((profile) => profile.id === activeId) ?? (profiles[0] as Profile);
    return { profiles, active };
  }, [raw, activeId]);
}
