# Lending and overdue safety

## Sub-features

Listing create/edit/remove, category filtering, borrowing dates, decisions, return and overdue blocking.

## How to get to it (user POV)

Sign in as a dedicated lender. Use `List a tool` and `My listings`. Use a second Clerk user as borrower.

## Driving it with browser control

Create a tool through `Tool name`, `Category`, `Condition` and `Description`. Edit it and verify the changed content. The borrower sees `Request to borrow` and cannot edit or remove it. Filter categories and verify both matching and empty states. Request valid dates through `From` and `Through`; `My requests` shows Pending. The lender's `Incoming requests` allows Approve or Decline. Approval changes the status to Approved. Either participant can use `Mark as returned` once the UTC start day has arrived. Verify Returned and restored catalog availability. Remove a listing and verify it disappears.

For the overdue regression, seed a synthetic local overdue loan and create a pending future request before advancing time in the backend test. New requests and pending approvals must reject while that loan remains unreturned. Returning it must allow a valid pending request to be approved. The regression is in `tests/backend.test.ts` and must fail against the unfixed code.

## Gotchas

Dates are inclusive UTC calendar days. A future-starting loan cannot be returned early. Do not wait for real time in tests; backend regression tests freeze the clock. An overdue outstanding loan blocks even later requested dates until return. Test actual permission rejection at the backend as well as visibility in the UI.
