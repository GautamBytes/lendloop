import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalAction,
  internalMutation,
  type MutationCtx,
} from "./_generated/server";
import { signBody, webhookSecret } from "./signature";

const MAX_ATTEMPTS = 4;
const CLAIM_TIMEOUT_MS = 120_000;
const RETRY_BASE_MS = 15_000;

export async function enqueueEvent(
  ctx: MutationCtx,
  loanId: Id<"loans">,
  kind: Doc<"outbox">["kind"],
  recipientSubject: string,
) {
  const id = await ctx.db.insert("outbox", {
    loanId,
    kind,
    recipientSubject,
    state: "queued",
    attempts: 0,
    nextAttemptAt: Date.now(),
  });
  await ctx.scheduler.runAfter(0, internal.outbox.deliver, { id });
}

export const recoverDue = internalMutation({
  args: {},
  handler: async (ctx) => {
    const due = await ctx.db
      .query("outbox")
      .withIndex("by_state_next_attempt", (q) =>
        q.eq("state", "queued").lte("nextAttemptAt", Date.now()),
      )
      .take(100);
    for (const event of due) {
      await ctx.scheduler.runAfter(0, internal.outbox.deliver, {
        id: event._id,
      });
    }
  },
});

export const claim = internalMutation({
  args: { id: v.id("outbox") },
  handler: async (ctx, { id }) => {
    const event = await ctx.db.get(id);
    if (!event || event.state !== "queued" || event.nextAttemptAt > Date.now())
      return null;

    if (event.attempts >= MAX_ATTEMPTS) {
      await ctx.db.patch(id, {
        state: "failed",
        lastFailure: "Delivery timed out.",
      });
      console.error("LendLoop delivery exhausted after timeouts", {
        eventId: id,
        attempts: event.attempts,
      });
      return null;
    }

    const attempt = event.attempts + 1;
    await ctx.db.patch(id, {
      attempts: attempt,
      nextAttemptAt: Date.now() + CLAIM_TIMEOUT_MS,
    });
    await ctx.scheduler.runAfter(CLAIM_TIMEOUT_MS, internal.outbox.deliver, {
      id,
    });
    return {
      attempt,
      eventId: id,
      kind: event.kind,
      loanId: event.loanId,
      recipientId: event.recipientSubject,
    };
  },
});

export const finish = internalMutation({
  args: {
    id: v.id("outbox"),
    attempt: v.number(),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { id, attempt, error }) => {
    const event = await ctx.db.get(id);
    if (!event || event.state !== "queued" || event.attempts !== attempt)
      return;

    if (!error) {
      await ctx.db.patch(id, {
        state: "delivered",
        deliveredAt: Date.now(),
        lastFailure: undefined,
      });
      return;
    }
    if (attempt >= MAX_ATTEMPTS) {
      await ctx.db.patch(id, { state: "failed", lastFailure: error });
      console.error("LendLoop delivery exhausted", {
        eventId: id,
        attempt,
        reason: error,
      });
      return;
    }
    const wait = RETRY_BASE_MS * 2 ** (attempt - 1);
    await ctx.db.patch(id, {
      nextAttemptAt: Date.now() + wait,
      lastFailure: error,
    });
    await ctx.scheduler.runAfter(wait, internal.outbox.deliver, { id });
  },
});

export const deliver = internalAction({
  args: { id: v.id("outbox") },
  handler: async (ctx, { id }): Promise<void> => {
    const claimed = await ctx.runMutation(internal.outbox.claim, { id });
    if (!claimed) return;

    const { attempt, ...event } = claimed;
    const url = process.env.N8N_WEBHOOK_URL;
    const secret = webhookSecret();
    let error: string | undefined;

    if (!url || !secret) {
      error = "Webhook configuration is missing.";
    } else {
      try {
        const body = JSON.stringify(event);
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(await signBody(secret, body)),
          },
          body,
          redirect: "error",
        });
        if (!response.ok)
          error = "Webhook returned HTTP " + response.status + ".";
      } catch {
        error = "Webhook delivery failed.";
      }
    }

    await ctx.runMutation(internal.outbox.finish, { id, attempt, error });
  },
});
