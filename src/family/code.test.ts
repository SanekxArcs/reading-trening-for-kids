import { describe, expect, it } from "vitest";
import { deriveKeys, familyLink, formatCode, newFamilyCode, parseFamilyCode } from "./code.ts";
import { open, seal } from "./seal.ts";

describe("the family code", () => {
  it("survives being written down, typed back and put in a link", () => {
    const code = newFamilyCode();
    expect(parseFamilyCode(code)).toBe(code);
    expect(parseFamilyCode(` ${formatCode(code).toLowerCase()} `)).toBe(code);
    expect(parseFamilyCode(familyLink("https://example.com/", code))).toBe(code);
  });

  it("is new every time", () => {
    expect(new Set(Array.from({ length: 50 }, newFamilyCode)).size).toBe(50);
  });

  it("refuses half a code and somebody else's QR code", () => {
    for (const raw of ["", "ABCD-EFGH", "https://example.com/pair?code=ABC234", "0".repeat(16)]) {
      expect(parseFamilyCode(raw), raw).toBeNull();
    }
  });
});

describe("a sealed box", () => {
  it("opens with the same code and shows nothing of what is inside", async () => {
    const code = newFamilyCode();
    const [here, there] = await Promise.all([deriveKeys(code), deriveKeys(code)]);
    expect(there.token).toBe(here.token);
    expect(here.token).not.toContain(code);

    const box = await seal(here.key, "lesson:1", { title: "Лисиця" });
    expect(new TextDecoder().decode(box)).not.toContain("Лисиця");
    expect(await open(there.key, "lesson:1", box)).toEqual({ title: "Лисиця" });
  });

  it("does not open with another code, or under another name", async () => {
    const { key } = await deriveKeys(newFamilyCode());
    const other = await deriveKeys(newFamilyCode());
    const box = await seal(key, "lesson:1", 1);
    await expect(open(other.key, "lesson:1", box)).rejects.toThrow();
    await expect(open(key, "lesson:2", box)).rejects.toThrow();
  });
});
