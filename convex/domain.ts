import { ConvexError, type Infer } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import type { category, condition } from "./schema";

type ListingInput = {
  name: string;
  category: Infer<typeof category>;
  condition: Infer<typeof condition>;
  description: string;
};

export async function requireViewer(ctx: Pick<QueryCtx, "auth">) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("Sign in to continue.");

  const adminSubjects = (process.env.LENDLOOP_ADMIN_SUBJECTS ?? "")
    .split(",")
    .map((subject) => subject.trim());

  return {
    subject: identity.subject,
    isAdmin: adminSubjects.includes(identity.subject),
  };
}

export function cleanListing(listing: ListingInput): ListingInput {
  const name = listing.name.trim();
  const description = listing.description.trim();

  if (!name || name.length > 80) {
    throw new ConvexError("Enter a tool name between 1 and 80 characters.");
  }
  if (!description || description.length > 400) {
    throw new ConvexError("Enter a description between 1 and 400 characters.");
  }
  return {
    name,
    category: listing.category,
    condition: listing.condition,
    description,
  };
}

export function utcDay(at = Date.now()) {
  return new Date(at).toISOString().slice(0, 10);
}

function isCalendarDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const time = Date.parse(value + "T00:00:00.000Z");
  return Number.isFinite(time) && utcDay(time) === value;
}

export function validateDateRange(startDate: string, endDate: string) {
  if (!isCalendarDay(startDate) || !isCalendarDay(endDate)) {
    throw new ConvexError("Choose valid start and end dates.");
  }
  if (startDate < utcDay()) {
    throw new ConvexError("Choose a start date from today onward.");
  }
  if (startDate > endDate) {
    throw new ConvexError("The end date must be on or after the start date.");
  }
}

export function overlaps(
  loan: Pick<Doc<"loans">, "startDate" | "endDate">,
  startDate: string,
  endDate: string,
) {
  return loan.startDate <= endDate && loan.endDate >= startDate;
}

export function loanSummary(loan: Doc<"loans">) {
  return {
    id: loan._id,
    listingId: loan.listingId,
    toolName: loan.toolName,
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    lastReminderAt: loan.lastReminderAt ?? null,
    updatedAt: loan.updatedAt,
  };
}
