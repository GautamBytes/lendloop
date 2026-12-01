import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  cleanListing,
  loanSummary,
  overlaps,
  requireViewer,
  utcDay,
  validateDateRange,
} from "./domain";
import { enqueueEvent } from "./outbox";
import { listingFields } from "./schema";

async function activeListings(ctx: QueryCtx) {
  return ctx.db
    .query("listings")
    .withIndex("by_removed", (q) => q.eq("removed", false))
    .collect();
}

async function loadListing(ctx: QueryCtx, id: Id<"listings">) {
  const listing = await ctx.db.get(id);
  if (!listing || listing.removed)
    throw new ConvexError("This listing is no longer available.");
  return listing;
}

async function loadLoan(ctx: QueryCtx, id: Id<"loans">) {
  const loan = await ctx.db.get(id);
  if (!loan) throw new ConvexError("We couldn't find this loan.");
  return loan;
}

async function conflictingLoan(
  ctx: MutationCtx,
  listingId: Id<"listings">,
  startDate: string,
  endDate: string,
) {
  const booked = await ctx.db
    .query("loans")
    .withIndex("by_listing_status", (q) =>
      q.eq("listingId", listingId).eq("status", "approved"),
    )
    .collect();

  const today = utcDay();
  return booked.some(
    (loan) => loan.endDate < today || overlaps(loan, startDate, endDate),
  );
}

async function refreshAvailability(
  ctx: MutationCtx,
  listingId: Id<"listings">,
) {
  const listing = await ctx.db.get(listingId);
  if (!listing || listing.removed) return;

  const approved = await ctx.db
    .query("loans")
    .withIndex("by_listing_status", (q) =>
      q.eq("listingId", listingId).eq("status", "approved"),
    )
    .collect();
  const today = utcDay();
  const checkedOut = approved.some((loan) => loan.startDate <= today);
  if (listing.checkedOut !== checkedOut)
    await ctx.db.patch(listingId, { checkedOut });
}

export const refreshListingAvailability = internalMutation({
  args: { listingId: v.id("listings") },
  handler: async (ctx, { listingId }) => refreshAvailability(ctx, listingId),
});

export const publicListings = query({
  args: {},
  handler: async (ctx) => {
    const listings = await activeListings(ctx);
    return listings
      .filter((item) => !item.checkedOut)
      .map(({ _id, name, category }) => ({
        id: _id,
        name,
        category,
      }));
  },
});

export const dashboard = query({
  args: {},
  handler: async (ctx) => {
    const { subject, isAdmin } = await requireViewer(ctx);
    const [listings, lenders, mine, incoming, allLoans] = await Promise.all([
      activeListings(ctx),
      ctx.db.query("lenders").collect(),
      ctx.db
        .query("loans")
        .withIndex("by_borrower", (q) => q.eq("borrowerSubject", subject))
        .order("desc")
        .collect(),
      ctx.db
        .query("loans")
        .withIndex("by_lender", (q) => q.eq("lenderSubject", subject))
        .order("desc")
        .collect(),
      isAdmin ? ctx.db.query("loans").order("desc").collect() : [],
    ]);
    const trustedSubjects = new Set(
      lenders
        .filter((lender) => lender.trusted)
        .map((lender) => lender.subject),
    );

    return {
      viewer: { isAdmin },
      listings: listings.map((listing) => ({
        id: listing._id,
        name: listing.name,
        category: listing.category,
        condition: listing.condition,
        description: listing.description,
        availability: listing.checkedOut
          ? ("on-loan" as const)
          : ("available" as const),
        isOwner: listing.ownerSubject === subject,
        trustedLender: trustedSubjects.has(listing.ownerSubject),
      })),
      myRequests: mine.map(loanSummary),
      incomingRequests: incoming.map(loanSummary),
      allLoans: allLoans.map(loanSummary),
    };
  },
});

export const createListing = mutation({
  args: listingFields,
  handler: async (ctx, args) => {
    const { subject } = await requireViewer(ctx);
    return ctx.db.insert("listings", {
      ...cleanListing(args),
      ownerSubject: subject,
      removed: false,
      checkedOut: false,
    });
  },
});

export const updateListing = mutation({
  args: { id: v.id("listings"), ...listingFields },
  handler: async (ctx, { id, ...fields }) => {
    const { subject } = await requireViewer(ctx);
    const listing = await loadListing(ctx, id);
    if (listing.ownerSubject !== subject)
      throw new ConvexError("You can only edit your own listings.");
    await ctx.db.patch(id, cleanListing(fields));
  },
});

export const removeListing = mutation({
  args: { id: v.id("listings") },
  handler: async (ctx, { id }) => {
    const { subject, isAdmin } = await requireViewer(ctx);
    const listing = await ctx.db.get(id);
    if (!listing) throw new ConvexError("We couldn't find this listing.");
    if (listing.ownerSubject !== subject && !isAdmin) {
      throw new ConvexError("You can only remove your own listings.");
    }
    if (listing.removed) return;

    const pending = await ctx.db
      .query("loans")
      .withIndex("by_listing_status", (q) =>
        q.eq("listingId", id).eq("status", "pending"),
      )
      .collect();
    await ctx.db.patch(id, { removed: true });
    for (const loan of pending) {
      await ctx.db.patch(loan._id, {
        status: "declined",
        updatedAt: Date.now(),
      });
      await enqueueEvent(ctx, loan._id, "declined", loan.borrowerSubject);
    }
  },
});

export const setTrustedLender = mutation({
  args: { listingId: v.id("listings"), trusted: v.boolean() },
  handler: async (ctx, { listingId, trusted }) => {
    const { isAdmin } = await requireViewer(ctx);
    if (!isAdmin)
      throw new ConvexError("Only an admin can change trusted lender status.");
    const listing = await loadListing(ctx, listingId);
    const lender = await ctx.db
      .query("lenders")
      .withIndex("by_subject", (q) => q.eq("subject", listing.ownerSubject))
      .unique();
    if (lender) await ctx.db.patch(lender._id, { trusted });
    else if (trusted)
      await ctx.db.insert("lenders", {
        subject: listing.ownerSubject,
        trusted,
      });
  },
});

export const requestLoan = mutation({
  args: {
    listingId: v.id("listings"),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (ctx, { listingId, startDate, endDate }) => {
    const { subject } = await requireViewer(ctx);
    const listing = await loadListing(ctx, listingId);
    if (listing.ownerSubject === subject)
      throw new ConvexError("You already own this listing.");

    validateDateRange(startDate, endDate);

    const pending = await ctx.db
      .query("loans")
      .withIndex("by_listing_status", (q) =>
        q.eq("listingId", listingId).eq("status", "pending"),
      )
      .collect();
    const sameRequest = pending.find(
      (loan) =>
        loan.borrowerSubject === subject &&
        loan.startDate === startDate &&
        loan.endDate === endDate,
    );
    if (sameRequest) return sameRequest._id;

    if (await conflictingLoan(ctx, listingId, startDate, endDate)) {
      throw new ConvexError(
        "This tool has another booking, or an earlier loan hasn't been returned yet.",
      );
    }

    const id = await ctx.db.insert("loans", {
      listingId,
      toolName: listing.name,
      borrowerSubject: subject,
      lenderSubject: listing.ownerSubject,
      startDate,
      endDate,
      status: "pending",
      updatedAt: Date.now(),
    });
    await enqueueEvent(ctx, id, "pending", listing.ownerSubject);
    return id;
  },
});

export const decideLoan = mutation({
  args: {
    id: v.id("loans"),
    decision: v.union(v.literal("approved"), v.literal("declined")),
  },
  handler: async (ctx, { id, decision }) => {
    const { subject } = await requireViewer(ctx);
    const loan = await loadLoan(ctx, id);
    if (loan.lenderSubject !== subject)
      throw new ConvexError(
        "Only the lender can approve or decline this request.",
      );
    if (loan.status === decision) return;
    if (loan.status !== "pending")
      throw new ConvexError("This request already has a decision.");

    if (decision === "approved") {
      await loadListing(ctx, loan.listingId);
      if (loan.endDate < utcDay())
        throw new ConvexError(
          "The dates for this request have already passed.",
        );
      if (
        await conflictingLoan(ctx, loan.listingId, loan.startDate, loan.endDate)
      ) {
        throw new ConvexError(
          "This tool has another booking, or an earlier loan hasn't been returned yet.",
        );
      }
    }

    await ctx.db.patch(id, { status: decision, updatedAt: Date.now() });
    if (decision === "approved") {
      await refreshAvailability(ctx, loan.listingId);
      if (loan.startDate > utcDay()) {
        await ctx.scheduler.runAt(
          Date.parse(loan.startDate + "T00:00:00.000Z"),
          internal.board.refreshListingAvailability,
          { listingId: loan.listingId },
        );
      }
    }
    await enqueueEvent(ctx, id, decision, loan.borrowerSubject);
  },
});

export const returnLoan = mutation({
  args: { id: v.id("loans") },
  handler: async (ctx, { id }) => {
    const { subject } = await requireViewer(ctx);
    const loan = await loadLoan(ctx, id);
    if (loan.borrowerSubject !== subject && loan.lenderSubject !== subject) {
      throw new ConvexError(
        "Only the borrower or lender can mark this loan returned.",
      );
    }
    if (loan.status === "returned") return;
    if (loan.status !== "approved")
      throw new ConvexError("Only approved loans can be returned.");
    if (loan.startDate > utcDay())
      throw new ConvexError("This loan has not started yet.");

    await ctx.db.patch(id, { status: "returned", updatedAt: Date.now() });
    await refreshAvailability(ctx, loan.listingId);
    const recipient =
      subject === loan.borrowerSubject
        ? loan.lenderSubject
        : loan.borrowerSubject;
    await enqueueEvent(ctx, id, "returned", recipient);
  },
});
