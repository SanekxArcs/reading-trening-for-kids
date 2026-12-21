// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { createBackup, readBackup, restoreBackup } from "./backup.ts";
import { db } from "./db.ts";
import { listTexts, saveText } from "./repositories.ts";

beforeEach(async () => {
  localStorage.clear();
  await Promise.all(db.tables.map((table) => table.clear()));
});

describe("backup", () => {
  it("brings back the texts and the settings of every child", async () => {
    await saveText({ body: "Кіт спить на печі.", title: "Кіт" });
    localStorage.setItem("read_master_settings", '{"level":"fluent"}');
    localStorage.setItem("read_master_settings:abc", '{"level":"beginner"}');
    const file = JSON.stringify(await createBackup());

    await db.texts.clear();
    localStorage.clear();
    await saveText({ body: "Щось інше.", title: "Інше" });

    const backup = readBackup(JSON.parse(file));
    expect(backup).not.toBeNull();
    if (backup) await restoreBackup(backup);

    expect((await listTexts()).map((text) => text.title)).toEqual(["Кіт"]);
    expect(localStorage.getItem("read_master_settings:abc")).toBe('{"level":"beginner"}');
  });

  it("leaves every other key out, the PIN and the API key among them", async () => {
    localStorage.setItem("read_master_pin", "secret");
    localStorage.setItem("read_master_gemini_key", "secret");
    expect(JSON.stringify(await createBackup())).not.toContain("secret");
  });

  it("does not write a key it does not own", async () => {
    const backup = await createBackup();
    backup.local["read_master_pin"] = "planted";
    await restoreBackup(backup);
    expect(localStorage.getItem("read_master_pin")).toBeNull();
  });

  it("refuses anything that is not a whole backup", async () => {
    const good = JSON.parse(JSON.stringify(await createBackup())) as Record<string, unknown>;
    expect(readBackup(null)).toBeNull();
    expect(readBackup({ ...good, v: 99 })).toBeNull();
    expect(readBackup({ ...good, tables: { texts: [] } })).toBeNull();
    expect(
      readBackup({ ...good, tables: { ...(good["tables"] as object), texts: [{ id: "x" }] } }),
    ).toBeNull();
  });
});
