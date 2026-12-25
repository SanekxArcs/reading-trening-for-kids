import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";

/** A long chapter with its questions is about 20 KB once gzipped. */
const MAX_BOX_BYTES = 300_000;
/** Devices keep their own copies, so what falls off the end is not lost. */
const MAX_BOXES = 2_000;
const MAX_ID = 100;
const PAGE = 20;
const ERASE_PAGE = 50;

async function hash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The token is 256 random-looking bits, so knowing it is the whole check. */
async function find(ctx: QueryCtx | MutationCtx, token: string) {
  const tokenHash = await hash(token);
  return ctx.db
    .query("families")
    .withIndex("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
    .unique();
}

export const create = mutation({
  args: { token: v.string() },
  returns: v.null(),
  handler: async (ctx, { token }) => {
    if (!/^[0-9a-f]{64}$/.test(token)) throw new ConvexError("BAD_TOKEN");
    if (await find(ctx, token)) return null;
    await ctx.db.insert("families", { tokenHash: await hash(token), rev: 0, count: 0 });
    return null;
  },
});

/** The latest revision, or null when there is no such family. Devices watch this. */
export const head = query({
  args: { token: v.string() },
  returns: v.union(v.number(), v.null()),
  handler: async (ctx, { token }) => (await find(ctx, token))?.rev ?? null,
});

/** The next few boxes after a revision, oldest first. Empty means up to date. */
export const pull = query({
  args: { token: v.string(), after: v.number() },
  returns: v.array(v.object({ itemId: v.string(), rev: v.number(), sealed: v.bytes() })),
  handler: async (ctx, { token, after }) => {
    const family = await find(ctx, token);
    if (!family) return [];
    const rows = await ctx.db
      .query("boxes")
      .withIndex("by_family_rev", (q) => q.eq("familyId", family._id).gt("rev", after))
      .take(PAGE);
    return rows.map(({ itemId, rev, sealed }) => ({ itemId, rev, sealed }));
  },
});

/** False when the family is gone. */
export const put = mutation({
  args: { token: v.string(), itemId: v.string(), sealed: v.bytes() },
  returns: v.boolean(),
  handler: async (ctx, { token, itemId, sealed }) => {
    if (sealed.byteLength > MAX_BOX_BYTES || itemId.length > MAX_ID) {
      throw new ConvexError("TOO_BIG");
    }
    const family = await find(ctx, token);
    if (!family) return false;

    const rev = family.rev + 1;
    let { count } = family;
    const existing = await ctx.db
      .query("boxes")
      .withIndex("by_family_item", (q) => q.eq("familyId", family._id).eq("itemId", itemId))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, { rev, sealed });
    } else {
      await ctx.db.insert("boxes", { familyId: family._id, itemId, rev, sealed });
      count += 1;
      if (count > MAX_BOXES) {
        const oldest = await ctx.db
          .query("boxes")
          .withIndex("by_family_rev", (q) => q.eq("familyId", family._id))
          .first();
        if (oldest) {
          await ctx.db.delete(oldest._id);
          count -= 1;
        }
      }
    }
    await ctx.db.patch(family._id, { rev, count });
    return true;
  },
});

/**
 * Deletes the family and everything in it, a page per call.
 *
 * True once there is nothing left, so the device calls until it hears that.
 */
export const erase = mutation({
  args: { token: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { token }) => {
    const family = await find(ctx, token);
    if (!family) return true;
    const rows = await ctx.db
      .query("boxes")
      .withIndex("by_family_rev", (q) => q.eq("familyId", family._id))
      .take(ERASE_PAGE);
    for (const row of rows) await ctx.db.delete(row._id);
    if (rows.length === ERASE_PAGE) return false;
    await ctx.db.delete(family._id);
    return true;
  },
});
