import type { FunctionArgs, FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import { categoryLabels } from "../tool-art";

export type Dashboard = FunctionReturnType<typeof api.board.dashboard>;
export type Listing = Dashboard["listings"][number];
export type Loan = Dashboard["myRequests"][number];
export type ListingFields = FunctionArgs<typeof api.board.createListing>;
export type Category = keyof typeof categoryLabels;
export type Condition = ListingFields["condition"];
export type LoanDecision = FunctionArgs<
  typeof api.board.decideLoan
>["decision"];
export type Section = keyof typeof sections;
export type DialogState =
  | { kind: "create" }
  | { kind: "edit"; listing: Listing }
  | { kind: "borrow"; listing: Listing }
  | { kind: "remove"; listing: Listing };
export type Feedback = { kind: "success" | "error"; text: string };

export const conditions = {
  "like-new": "Like new",
  good: "Good",
  fair: "Fair",
};
export const statuses = {
  pending: "Pending",
  approved: "Approved",
  declined: "Declined",
  returned: "Returned",
};
export const sections = {
  browse: "Browse tools",
  listings: "My listings",
  requests: "My requests",
  incoming: "Incoming requests",
  all: "All loans",
};
const dateFormatter = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
export function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}
export function dateLabel(date: string | number) {
  return dateFormatter.format(
    typeof date === "string" ? new Date(`${date}T00:00:00Z`) : date,
  );
}
export function isCategory(
  value: FormDataEntryValue | null,
): value is Category {
  return typeof value === "string" && Object.hasOwn(categoryLabels, value);
}
export function isCondition(
  value: FormDataEntryValue | null,
): value is Condition {
  return typeof value === "string" && Object.hasOwn(conditions, value);
}
