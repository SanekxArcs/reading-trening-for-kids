import { describe, expect, it } from "vitest";
import type { StoredSession } from "@/data/db";
import type { StoredText } from "@/engine";
import { nextText } from "./nextText.ts";

const text = (id: string) => ({ id }) as StoredText;
const read = (textId: string, finishedAt: number | null) =>
  ({ textId, finishedAt }) as StoredSession;

describe("nextText", () => {
  it("offers something new before anything already read", () => {
    const next = nextText([text("a"), text("b"), text("c")], [read("a", 5), read("b", 6)], "a");
    expect(next?.id).toBe("c");
  });

  it("falls back to whatever was read longest ago", () => {
    const sessions = [read("a", 9), read("b", 7), read("c", 3), read("c", 8)];
    expect(nextText([text("a"), text("b"), text("c")], sessions, "a")?.id).toBe("b");
  });

  it("does not count an abandoned round as reading", () => {
    expect(nextText([text("a"), text("b")], [read("b", null)], "a")?.id).toBe("b");
  });

  it("has nothing to offer when this is the only text", () => {
    expect(nextText([text("a")], [], "a")).toBeNull();
  });
});
