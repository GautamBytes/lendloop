import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { utcDay } from "./domain";
import type { Doc } from "./_generated/dataModel";

const samples: Array<
  Pick<Doc<"listings">, "name" | "category" | "condition" | "description">
> = [
  {
    name: "Cordless drill",
    category: "power-tools",
    condition: "good",
    description: "18 V drill with a spare battery and a basic bit set.",
  },
  {
    name: "Garden spade",
    category: "garden",
    condition: "fair",
    description: "Steel spade for digging beds. Please rinse before returning.",
  },
  {
    name: "Cast iron Dutch oven",
    category: "kitchen",
    condition: "like-new",
    description: "Five-quart enameled pot with a lid.",
  },
  {
    name: "Two-person tent",
    category: "camping",
    condition: "good",
    description: "Freestanding tent with stakes, rainfly, and carry bag.",
  },
  {
    name: "Folding step ladder",
    category: "other",
    condition: "good",
    description: "Sturdy three-step ladder for household jobs.",
  },
  {
    name: "Hedge shears",
    category: "garden",
    condition: "good",
    description: "Manual shears for light trimming and pruning.",
  },
];

export const seed = internalMutation({
  args: { ownerSubject: v.string() },
  handler: async (ctx, { ownerSubject }) => {
    if (!ownerSubject.trim()) throw new Error("An owner subject is required.");

    const existing = await ctx.db
      .query("listings")
      .withIndex("by_owner", (q) => q.eq("ownerSubject", ownerSubject))
      .collect();
    const ids = [];

    for (const sample of samples) {
      const match = existing.find((listing) => listing.name === sample.name);
      ids.push(
        match?._id ??
          (await ctx.db.insert("listings", {
            ...sample,
            ownerSubject,
            removed: false,
            checkedOut: false,
          })),
      );
    }

    return ids;
  },
});

export const overdue = internalMutation({
  args: { borrowerSubject: v.string(), lenderSubject: v.string() },
  handler: async (ctx, { borrowerSubject, lenderSubject }) => {
    if (
      !borrowerSubject.trim() ||
      !lenderSubject.trim() ||
      borrowerSubject === lenderSubject
    ) {
      throw new Error("Two distinct fixture subjects are required.");
    }
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const toolName = "Fixture hedge trimmer";
    const listingId = await ctx.db.insert("listings", {
      ownerSubject: lenderSubject,
      removed: false,
      checkedOut: true,
      name: toolName,
      category: "garden",
      condition: "good",
      description: "Synthetic listing used to verify overdue reminders.",
    });
    return ctx.db.insert("loans", {
      listingId,
      toolName,
      borrowerSubject,
      lenderSubject,
      startDate: utcDay(now - 4 * day),
      endDate: utcDay(now - 2 * day),
      status: "approved",
      updatedAt: now - 4 * day,
    });
  },
});
