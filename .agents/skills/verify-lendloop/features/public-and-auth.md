# Public catalog and authentication

## Sub-features

Public names/categories, sign-in, session-backed Convex access and sign-out.

## How to get to it (user POV)

Open the canonical localhost app URL without an active Clerk session.

## Driving it with browser control

Check `Available tools` and confirm no owner, condition or description is shown. Click `Sign in to lend or borrow` and complete Clerk development verification using a dedicated test user. Verify `Tool board`, `My listings`, `My requests` and `Incoming requests`. Sign out using `Open user menu`. Verify the public catalog returns and private listing descriptions disappear.

## Gotchas

The public backend must contain seed tools to verify its projection. Do not disable Clerk or use synthetic backend identities to claim sign-in passed. Wait for verification preparation before entering the development test code. Use localhost for both the server binding and app URL.
