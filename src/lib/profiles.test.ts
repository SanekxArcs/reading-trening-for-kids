// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  activeProfileId,
  addProfile,
  listProfiles,
  MAIN_PROFILE,
  profileKey,
  removeProfile,
  switchProfile,
} from "./profiles.ts";
import { raisePlayerLevel, readPlayerLevel } from "./playerLevel.ts";

beforeEach(() => localStorage.clear());

describe("profiles", () => {
  it("starts with one child, on the keys the app always used", () => {
    expect(listProfiles()).toHaveLength(1);
    expect(profileKey("read_master_level")).toBe("read_master_level");
  });

  it("keeps each child's level apart", () => {
    raisePlayerLevel();
    const second = addProfile();
    switchProfile(second.id);
    expect(readPlayerLevel()).toBe(1);
    switchProfile(MAIN_PROFILE);
    expect(readPlayerLevel()).toBe(2);
  });

  it("gives a new child a face nobody has yet", () => {
    addProfile();
    addProfile();
    expect(new Set(listProfiles().map((profile) => profile.avatar)).size).toBe(3);
  });

  it("falls back to the first child when the active one is removed", () => {
    const second = addProfile();
    switchProfile(second.id);
    raisePlayerLevel();
    removeProfile(second.id);
    expect(activeProfileId()).toBe(MAIN_PROFILE);
    expect(Object.keys(localStorage).some((key) => key.endsWith(second.id))).toBe(false);
  });

  it("never removes the first child", () => {
    addProfile();
    removeProfile(MAIN_PROFILE);
    expect(listProfiles()).toHaveLength(2);
  });

  it("survives nonsense in storage", () => {
    localStorage.setItem("read_master_profiles", "{oops");
    expect(listProfiles()).toHaveLength(1);
  });
});
