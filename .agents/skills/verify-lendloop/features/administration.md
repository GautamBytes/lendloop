# Administration

## Sub-features

Admin-only all-loan access, trusted lender status and removal of another user's listing.

## How to get to it (user POV)

Sign in with a dedicated Clerk user whose exact subject is in the local Convex admin allowlist.

## Driving it with browser control

Verify `All loans` appears only for the admin and includes the lender/borrower journey's loan. In `Browse tools`, click `Mark trusted` on the lender's listing and verify `Trusted lender` appears and the action becomes `Remove trusted status`. Toggle it back and verify the badge disappears. Use `Remove` and confirm `Remove listing`; verify the listing disappears while its loan history remains accessible.

## Gotchas

A trusted badge grants no permissions. An empty allowlist grants no admin rights. Configure only synthetic test users for verification and never elevate a normal user's account just to finish a test.
