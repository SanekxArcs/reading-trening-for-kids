import { useSyncExternalStore } from "react";

/**
 * Whether this device is linked, and which end of the link it is.
 *
 * The code opens everything the family sends, so it lives beside the API key
 * rather than in the settings, and stays out of the backup for the same reason.
 */

export type FamilyRole = "parent" | "child";

export interface FamilyLink {
  code: string;
  role: FamilyRole;
}

const LINK_KEY = "read_master_family";
const DEVICE_KEY = "read_master_device";

const listeners = new Set<() => void>();

function raw(): string | null {
  try {
    return localStorage.getItem(LINK_KEY);
  } catch {
    return null;
  }
}

let parsedFrom: string | null = null;
let parsed: FamilyLink | null = null;

/** The same object for the same link, so React can compare it. */
export function readLink(): FamilyLink | null {
  const value = raw();
  if (value !== parsedFrom) {
    parsedFrom = value;
    parsed = null;
    try {
      const input = JSON.parse(value ?? "null") as Partial<FamilyLink> | null;
      if (typeof input?.code === "string" && (input.role === "parent" || input.role === "child")) {
        parsed = { code: input.code, role: input.role };
      }
    } catch {
      // Not ours to repair: an unreadable link is no link.
    }
  }
  return parsed;
}

/** False when the browser would not keep it, which makes linking pointless. */
export function writeLink(link: FamilyLink | null): boolean {
  try {
    if (link) localStorage.setItem(LINK_KEY, JSON.stringify(link));
    else localStorage.removeItem(LINK_KEY);
  } catch {
    return false;
  }
  for (const listener of listeners) listener();
  return true;
}

/** Tells two tablets apart: the first child on each of them is called "main". */
export function deviceId(): string {
  const known = localStorage.getItem(DEVICE_KEY);
  if (known) return known;
  const made = crypto.randomUUID();
  localStorage.setItem(DEVICE_KEY, made);
  return made;
}

export const childKey = (profileId: string, device = deviceId()): string =>
  `${device}:${profileId}`;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export const useFamilyLink = (): FamilyLink | null => useSyncExternalStore(subscribe, readLink);
