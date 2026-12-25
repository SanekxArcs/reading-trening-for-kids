import { liveQuery } from "dexie";
import { useEffect, useSyncExternalStore } from "react";
import { clearFamily, markSent, readCursor, readOutbox, writeCursor } from "@/data/family";
import { watchProfiles } from "@/lib/profiles";
import { deriveKeys, newFamilyCode, type FamilyKeys } from "./code.ts";
import { readLink, useFamilyLink, writeLink, type FamilyLink, type FamilyRole } from "./link.ts";
import { receive, reportChildren, type Message } from "./messages.ts";
import { open, seal } from "./seal.ts";
import type { Transport } from "./transport.ts";

/**
 * Keeping two linked devices in step.
 *
 * Everything is written to the device first and sent when it can be, so neither
 * the child nor the parent ever waits for a network. A family that never links
 * a device never opens a connection, and never even loads the code for one.
 */

const url = import.meta.env.VITE_CONVEX_URL;

/** Whether this build has a server to link through at all. */
export const canLink = Boolean(url) && typeof crypto !== "undefined" && Boolean(crypto.subtle);

/** After storage or the server failed, how long before trying again. */
const RETRY_MS = 15_000;

export type SyncStatus = "connecting" | "ready" | "gone";

let status: SyncStatus = "connecting";
const listeners = new Set<() => void>();

function setStatus(next: SyncStatus): void {
  status = next;
  for (const listener of listeners) listener();
}

export const useSyncStatus = (): SyncStatus =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status,
  );

let shared: Promise<Transport> | null = null;

function transport(): Promise<Transport> {
  shared ??= import("./transport.ts")
    .then(({ convexTransport }) => convexTransport(url ?? ""))
    .catch((error: unknown) => {
      shared = null;
      throw error;
    });
  return shared;
}

/** Runs a job one at a time; asking again while it runs means once more after. */
function oneAtATime(job: () => Promise<void>, stopped: () => boolean): () => void {
  let running = false;
  let again = false;
  const run = async () => {
    if (stopped()) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        await job();
      } while (again && !stopped());
    } catch (error) {
      console.error("[read-master] sync failed", error);
      setTimeout(() => void run(), RETRY_MS);
    } finally {
      running = false;
    }
  };
  return () => void run();
}

/** Sends everything waiting. False when the family is gone. */
export async function pushAll(server: Transport, { token, key }: FamilyKeys): Promise<boolean> {
  for (const { itemId, value, stamp } of await readOutbox()) {
    if (!(await server.put(token, itemId, await seal(key, itemId, value)))) return false;
    await markSent(itemId, stamp);
  }
  return true;
}

/** Takes in everything new, and remembers how far it got. */
export async function pullAll(
  server: Transport,
  { token, key }: FamilyKeys,
  role: FamilyRole,
  stopped: () => boolean = () => false,
): Promise<void> {
  for (;;) {
    const boxes = await server.pull(token, await readCursor());
    if (boxes.length === 0) return;
    for (const box of boxes) {
      let message: Message | null = null;
      try {
        message = (await open(key, box.itemId, box.sealed)) as Message;
      } catch (error) {
        // It will not open next time either, and must not block the rest.
        console.error("[read-master] a box would not open", error);
      }
      // Unlinked in the meantime: what was just cleared must not come back.
      if (stopped()) return;
      if (message) await receive(message, role);
      await writeCursor(box.rev);
    }
  }
}

const tellChildren = () => void reportChildren().catch(() => {});

/** Keeps this device in step until told to stop. */
export function runSync(link: FamilyLink, connect = transport): () => void {
  let stopped = false;
  const cleanups: (() => void)[] = [];
  const isStopped = () => stopped;
  setStatus("connecting");

  const start = async () => {
    const [server, keys] = await Promise.all([connect(), deriveKeys(link.code)]);
    if (stopped) return;

    const pull = oneAtATime(() => pullAll(server, keys, link.role, isStopped), isStopped);
    const push = oneAtATime(async () => {
      if (!(await pushAll(server, keys)) && !stopped) setStatus("gone");
    }, isStopped);

    cleanups.push(
      server.watch(keys.token, (rev) => {
        setStatus(rev === null ? "gone" : "ready");
        if (rev !== null) pull();
      }),
    );

    const waiting = liveQuery(readOutbox).subscribe({
      next: (rows) => rows.length > 0 && push(),
      error: (error: unknown) => console.error("[read-master] sync failed", error),
    });
    cleanups.push(() => waiting.unsubscribe());

    if (link.role === "child") {
      tellChildren();
      cleanups.push(watchProfiles(tellChildren));
    }
  };

  const attempt = () =>
    void start().catch((error: unknown) => {
      // The chunk could not be loaded: a first start without a network.
      console.error("[read-master] sync could not start", error);
      const handle = setTimeout(attempt, RETRY_MS);
      cleanups.push(() => clearTimeout(handle));
    });
  attempt();

  return () => {
    stopped = true;
    for (const cleanup of cleanups) cleanup();
  };
}

/** Mounted once, at the root. */
export function useFamilySync(): void {
  const link = useFamilyLink();
  useEffect(() => (link && canLink ? runSync(link) : undefined), [link]);
}

// ─── Linking ──────────────────────────────────────────────────────────────

export type LinkOutcome = "linked" | "unknown-code" | "failed";

/** How long a person is left looking at a spinner before being told. */
const PATIENCE_MS = 12_000;

function inTime<T>(work: Promise<T>): Promise<T> {
  return Promise.race([
    work,
    new Promise<never>((_resolve, reject) => {
      setTimeout(() => reject(new Error("No answer from the server")), PATIENCE_MS);
    }),
  ]);
}

async function remember(code: string, role: FamilyRole): Promise<LinkOutcome> {
  await clearFamily();
  return writeLink({ code, role }) ? "linked" : "failed";
}

/** Opens a new mailbox. The code to it is then on this device and nowhere else. */
export async function createFamily(role: FamilyRole, connect = transport): Promise<LinkOutcome> {
  try {
    const code = newFamilyCode();
    const { token } = await deriveKeys(code);
    await inTime(connect().then((server) => server.create(token)));
    return await remember(code, role);
  } catch (error) {
    console.error("[read-master] could not create a family", error);
    return "failed";
  }
}

export async function joinFamily(
  code: string,
  role: FamilyRole,
  connect = transport,
): Promise<LinkOutcome> {
  try {
    const { token } = await deriveKeys(code);
    const server = await inTime(connect());
    const head = await inTime(
      new Promise<number | null>((resolve) => {
        const stop = server.watch(token, (rev) => {
          resolve(rev);
          // Not before `watch` has returned: the answer may already be cached.
          queueMicrotask(() => stop());
        });
      }),
    );
    return head === null ? "unknown-code" : await remember(code, role);
  } catch (error) {
    console.error("[read-master] could not join a family", error);
    return "failed";
  }
}

/** Forgets the link on this device only. */
export async function unlink(): Promise<void> {
  writeLink(null);
  await clearFamily();
}

/** Deletes everything the server holds for this family, then forgets the link. */
export async function eraseFamily(connect = transport): Promise<boolean> {
  const link = readLink();
  if (!link) return true;
  try {
    const { token } = await deriveKeys(link.code);
    const server = await inTime(connect());
    while (!(await inTime(server.erase(token))));
    await unlink();
    return true;
  } catch (error) {
    console.error("[read-master] could not erase the family", error);
    return false;
  }
}
