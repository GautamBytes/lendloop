# Admin controls

## Sub-features

Viewing all loans, changing trusted-lender badges, and removing another user's listing.

## How to get to it (user POV)

Sign in with a Clerk test user whose ID is in the local Convex admin allowlist.

## Driving it with browser control

Check that only the admin sees `All loans`. Open it and find the loan from the lender and borrower walkthrough.

In `Browse tools`, click `Mark trusted` on the lender's listing. Check that `Trusted lender` appears and the button changes to `Remove trusted status`. Remove the badge and check that it disappears.

Use `Remove`, then confirm with `Remove listing`. The tool should disappear, but its loan history should still be available.

## Gotchas

The trusted badge doesn't give a user extra permissions. An empty allowlist means nobody is an admin. Use test accounts for this check; don't promote a real user just to complete the walkthrough.
