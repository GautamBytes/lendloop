import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const category = v.union(
  v.literal("power-tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("other"),
);
export const condition = v.union(
  v.literal("like-new"),
  v.literal("good"),
  v.literal("fair"),
);
export const listingFields = {
  name: v.string(),
  category,
  condition,
  description: v.string(),
};
export const loanStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
);

export default defineSchema({
  listings: defineTable({
    ...listingFields,
    ownerSubject: v.string(),
    removed: v.boolean(),
    checkedOut: v.optional(v.boolean()),
  })
    .index("by_removed", ["removed"])
    .index("by_owner", ["ownerSubject"]),
  lenders: defineTable({
    subject: v.string(),
    trusted: v.boolean(),
  }).index("by_subject", ["subject"]),
  loans: defineTable({
    listingId: v.id("listings"),
    toolName: v.string(),
    borrowerSubject: v.string(),
    lenderSubject: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatus,
    updatedAt: v.number(),
    lastReminderAt: v.optional(v.number()),
  })
    .index("by_listing_status", ["listingId", "status"])
    .index("by_lender", ["lenderSubject"])
    .index("by_borrower", ["borrowerSubject"])
    .index("by_status_end_date", ["status", "endDate"]),
  outbox: defineTable({
    loanId: v.id("loans"),
    kind: loanStatus,
    recipientSubject: v.string(),
    attempts: v.number(),
    state: v.union(
      v.literal("queued"),
      v.literal("delivered"),
      v.literal("failed"),
    ),
    nextAttemptAt: v.number(),
    lastFailure: v.optional(v.string()),
    deliveredAt: v.optional(v.number()),
  }).index("by_state_next_attempt", ["state", "nextAttemptAt"]),
  reminders: defineTable({
    loanId: v.id("loans"),
    day: v.string(),
    deliveredAt: v.optional(v.number()),
  }).index("by_loan_day", ["loanId", "day"]),
});
