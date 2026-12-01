// @ts-check
import { createClerkClient } from "@clerk/backend";

export const roles = ["lender", "borrower", "admin"];

export function clerkClient() {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey?.startsWith("sk_test_")) {
    throw new Error("Browser tests require a Clerk development secret key.");
  }
  return createClerkClient({ secretKey });
}

/**
 * @param {string} runId
 * @param {(actors: Record<string, { id: string, email: string }>) => Promise<void>} onCreated
 */
export async function createActors(runId, onCreated) {
  const clerk = clerkClient();
  const { data: templates } = await clerk.jwtTemplates.list();
  if (!templates.some((template) => template.name === "convex")) {
    throw new Error(
      "Enable Clerk's Convex integration before running browser tests.",
    );
  }
  /** @type {Record<string, { id: string, email: string }>} */
  const actors = {};
  for (const role of roles) {
    const email = `lendloop-${runId}-${role}+clerk_test@example.com`;
    const user = await clerk.users.createUser({
      emailAddress: [email],
      firstName: "Browser test",
      lastName: role,
      skipPasswordRequirement: true,
      privateMetadata: { lendloopBrowserRun: runId },
    });
    actors[role] = { id: user.id, email };
    await onCreated(actors);
  }
  return actors;
}

/** @param {{ runId: string, actors: Record<string, { id: string, email: string }> }} state */
export async function removeActors(state) {
  const clerk = clerkClient();
  for (const actor of Object.values(state.actors)) {
    let user;
    try {
      user = await clerk.users.getUser(actor.id);
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "status" in error &&
        error.status === 404
      )
        continue;
      throw error;
    }
    if (
      user.privateMetadata.lendloopBrowserRun !== state.runId ||
      !user.emailAddresses.some(
        (address) => address.emailAddress === actor.email,
      )
    ) {
      throw new Error(
        "Refusing to remove a Clerk user outside this browser-test run.",
      );
    }
    await clerk.users.deleteUser(actor.id);
  }
}
