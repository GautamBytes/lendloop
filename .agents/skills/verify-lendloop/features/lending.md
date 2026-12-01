# Lending and overdue tools

## Sub-features

Creating, editing, and removing listings; filtering categories; choosing dates; handling requests; recording returns; and blocking overdue tools.

## How to get to it (user POV)

Sign in as a test lender. Use `List a tool` and `My listings`. Switch to a different Clerk test user when you try borrowing.

## Driving it with browser control

Create a tool using `Tool name`, `Category`, `Condition`, and `Description`. Edit it and check that the new content appears.

As the borrower, check that the listing has `Request to borrow` but no edit or remove controls. Try a category with a matching tool and one with no matches. Search by name or description, combine that with a category, and use `Clear filters` to reset both.

Check that the form explains UTC and inclusive dates. Choose valid `From` and `Through` dates and send a request. It should appear as Pending in `My requests`. Switch to the lender and use Approve or Decline in `Incoming requests`.

After approval, check that the status is Approved. Once the start day has arrived in UTC, either person can use `Mark as returned`. Check for Returned and restored catalog availability. Remove a listing and check that it disappears from the board.

The overdue regression in `tests/backend.test.ts` creates a future request before advancing the clock. Once an earlier loan becomes overdue, new requests and pending approvals must fail. Return the overdue loan, then check that a valid pending request can be approved. This test must fail against the old implementation.

The automated `tests/browser/lending.spec.ts` covers the role-switching journey. `board.spec.ts` checks search, filter reset, keyboard focus and accessible fields. `overdue.spec.ts` checks the Overdue label, real n8n reminder activity, and return.

## Gotchas

Dates include both the start and end day and use UTC. You can't return a future loan early. Freeze the clock in backend tests instead of waiting for real time to pass. An overdue loan blocks even later dates until it's returned. Check actual backend permission failures as well as which buttons are visible.
