import { db } from "./db.ts";

/**
 * Everything on this device, in one file.
 *
 * There is no server holding a second copy, so clearing the browser or losing
 * the tablet loses every text and every evening of progress. This is the only
 * protection against that.
 *
 * The API key and the parent PIN are left out: the file ends up in a downloads
 * folder or a chat, and neither of those belongs there.
 */

const KIND = "chytayko.backup";
const VERSION = 1;

/** Prefixes, because every child after the first has a suffixed copy. */
const LOCAL_KEYS = [
  "read_master_settings",
  "read_master_level",
  "read_master_lang",
  "read_master_theme",
  "read_master_profiles",
  "read_master_active_profile",
];

const isOurs = (key: string) =>
  LOCAL_KEYS.some((base) => key === base || key.startsWith(`${base}:`));

/** Each table, the key every row must have, and what a row is useless without. */
const TABLES = {
  texts: { key: "id", strings: ["title", "body", "lang"], arrays: [] },
  questionSets: { key: "cacheKey", strings: ["textId", "level"], arrays: ["questions"] },
  sessions: { key: "id", strings: ["textId", "cacheKey", "level"], arrays: [] },
  answers: { key: "id", strings: ["sessionId", "verdict"], arrays: [] },
  stats: { key: "id", strings: [], arrays: [] },
} as const;

type TableName = keyof typeof TABLES;
const NAMES = Object.keys(TABLES) as TableName[];
type Row = Record<string, unknown>;

export interface Backup {
  kind: typeof KIND;
  v: number;
  createdAt: number;
  tables: Record<TableName, Row[]>;
  local: Record<string, string>;
}

export async function createBackup(now = Date.now()): Promise<Backup> {
  const tables = {} as Record<TableName, Row[]>;
  await db.transaction(
    "r",
    NAMES.map((name) => db.table(name)),
    async () => {
      for (const name of NAMES) tables[name] = (await db.table(name).toArray()) as Row[];
    },
  );

  const local: Record<string, string> = {};
  for (const key of Object.keys(localStorage)) {
    if (isOurs(key)) local[key] = localStorage.getItem(key) ?? "";
  }
  return { kind: KIND, v: VERSION, createdAt: now, tables, local };
}

const isRow = (value: unknown): value is Row => typeof value === "object" && value !== null;

/** Null for anything that is not a whole backup this version can read. */
export function readBackup(raw: unknown): Backup | null {
  if (!isRow(raw) || raw["kind"] !== KIND || raw["v"] !== VERSION) return null;
  const { tables, local } = raw;
  if (!isRow(tables) || !isRow(local)) return null;

  for (const name of NAMES) {
    const { key, strings, arrays } = TABLES[name];
    const rows = tables[name];
    if (!Array.isArray(rows)) return null;
    const whole = rows.every(
      (row) =>
        isRow(row) &&
        [key, ...strings].every((field) => typeof row[field] === "string") &&
        arrays.every((field) => Array.isArray(row[field])),
    );
    if (!whole) return null;
  }
  return raw as unknown as Backup;
}

/**
 * Replaces what is here with what is in the file.
 *
 * One transaction: a file that fails halfway leaves the device as it was
 * rather than with half of each.
 */
export async function restoreBackup(backup: Backup): Promise<void> {
  await db.transaction(
    "rw",
    NAMES.map((name) => db.table(name)),
    async () => {
      for (const name of NAMES) {
        await db.table(name).clear();
        await db.table(name).bulkPut(backup.tables[name]);
      }
    },
  );

  for (const key of Object.keys(localStorage)) if (isOurs(key)) localStorage.removeItem(key);
  for (const [key, value] of Object.entries(backup.local)) {
    if (isOurs(key) && typeof value === "string") localStorage.setItem(key, value);
  }
}
