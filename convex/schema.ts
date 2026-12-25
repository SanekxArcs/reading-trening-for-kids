import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * A mailbox between a parent's phone and a child's tablet.
 *
 * The server is told nothing it does not need. What a box holds is encrypted on
 * the device with a key made from the family code, and the code itself never
 * comes here: only a hash of a token derived from it, to tell families apart.
 */
export default defineSchema({
  families: defineTable({
    tokenHash: v.string(),
    /** Goes up by one with every change; devices ask for what is newer. */
    rev: v.number(),
    /** Boxes stored, so the oldest can go once there are too many. */
    count: v.number(),
  }).index("by_tokenHash", ["tokenHash"]),

  boxes: defineTable({
    familyId: v.id("families"),
    /** Chosen by the device, so sending the same thing twice stores it once. */
    itemId: v.string(),
    rev: v.number(),
    sealed: v.bytes(),
  })
    .index("by_family_item", ["familyId", "itemId"])
    .index("by_family_rev", ["familyId", "rev"]),
});
