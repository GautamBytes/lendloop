# Public catalog and sign-in

## Sub-features

Browsing names and categories, signing in with Clerk, loading a signed-in Convex session, and signing out.

## How to get to it (user POV)

Open the app's localhost URL while signed out.

## Driving it with browser control

Check `Available tools`. You should see names and categories, without owners, conditions, or descriptions.

Click `Sign in to lend or borrow` and complete Clerk's development verification with a test user. Check that `Tool board`, `My listings`, `My requests`, and `Incoming requests` appear.

Use `Open user menu` and `Sign out`. The public catalog should return, and private listing descriptions should disappear.

## Gotchas

Add example tools first so you have something to check. Keep Clerk enabled and use a real browser sign-in; a backend identity override doesn't verify login. Wait until Clerk has prepared the code before entering it. Use `localhost` for the server hostname and the app URL.
