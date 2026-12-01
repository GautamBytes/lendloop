import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.{ts,js}");
const SECRET = "lendloop-test-secret-value-that-is-over-32-characters";
const TOOL = {
  name: "  Cordless drill  ",
  category: "power-tools",
  condition: "good",
  description: "18 V drill and battery.",
} as const;

const TODAY = "2026-11-14";
const TOMORROW = "2026-11-15";
const DAY_AFTER = "2026-11-16";

function actors() {
  const t = convexTest(schema, modules);
  return {
    t,
    lender: t.withIdentity({ subject: "lender" }),
    borrower: t.withIdentity({ subject: "borrower" }),
    outsider: t.withIdentity({ subject: "outsider" }),
    admin: t.withIdentity({ subject: "admin" }),
  };
}

function signedRequest(body: string, offsetSeconds = 0) {
  const timestamp = String(Math.floor(Date.now() / 1000) + offsetSeconds);
  const signature = createHmac("sha256", SECRET)
    .update(timestamp + "." + body)
    .digest("hex");
  return {
    method: "POST",
    body,
    headers: {
      "content-type": "application/json",
      "x-lendloop-timestamp": timestamp,
      "x-lendloop-signature": signature,
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(TODAY + "T12:00:00Z"));
  vi.stubEnv("LENDLOOP_ADMIN_SUBJECTS", "admin");
  vi.stubEnv("LENDLOOP_WEBHOOK_SECRET", SECRET);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("listings and permissions", () => {
  it("restricts the public projection and checks ownership and the admin allowlist", async () => {
    const { t, lender, borrower, admin } = actors();
    await expect(t.mutation(api.board.createListing, TOOL)).rejects.toThrow(
      "Sign in",
    );
    await expect(t.query(api.board.dashboard, {})).rejects.toThrow("Sign in");

    const id = await lender.mutation(api.board.createListing, TOOL);
    expect(await t.query(api.board.publicListings, {})).toEqual([
      { id, name: "Cordless drill", category: "power-tools" },
    ]);

    await expect(
      borrower.mutation(api.board.updateListing, { ...TOOL, id }),
    ).rejects.toThrow("own listings");
    await expect(
      borrower.mutation(api.board.removeListing, { id }),
    ).rejects.toThrow("own listings");
    await expect(
      borrower.mutation(api.board.setTrustedLender, {
        listingId: id,
        trusted: true,
      }),
    ).rejects.toThrow("Only an admin");
    await expect(
      admin.mutation(api.board.updateListing, { ...TOOL, id }),
    ).rejects.toThrow("own listings");

    await lender.mutation(api.board.updateListing, {
      ...TOOL,
      id,
      name: "Updated drill",
    });
    await admin.mutation(api.board.setTrustedLender, {
      listingId: id,
      trusted: true,
    });
    const secondId = await lender.mutation(api.board.createListing, {
      ...TOOL,
      name: "Hammer drill",
    });
    const board = await borrower.query(api.board.dashboard, {});
    expect(board.listings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id,
          name: "Updated drill",
          isOwner: false,
          trustedLender: true,
        }),
        expect.objectContaining({ id: secondId, trustedLender: true }),
      ]),
    );
    expect(board.viewer).toEqual({ isAdmin: false });

    await admin.mutation(api.board.removeListing, { id });
    await lender.mutation(api.board.removeListing, { id: secondId });
    expect(await t.query(api.board.publicListings, {})).toEqual([]);
  });

  it("declines pending requests on removal and keeps existing loans visible to their parties", async () => {
    const { t, lender, borrower } = actors();
    const listingId = await lender.mutation(api.board.createListing, TOOL);
    const id = await borrower.mutation(api.board.requestLoan, {
      listingId,
      startDate: TODAY,
      endDate: TOMORROW,
    });
    await lender.mutation(api.board.removeListing, { id: listingId });
    expect(
      (await borrower.query(api.board.dashboard, {})).myRequests,
    ).toMatchObject([{ id, status: "declined" }]);
    expect(await t.query(api.board.publicListings, {})).toEqual([]);
    expect(
      await t.run((ctx) => ctx.db.query("outbox").collect()),
    ).toMatchObject([
      { loanId: id, kind: "pending" },
      { loanId: id, kind: "declined" },
    ]);
  });
});

describe("loan lifecycle", () => {
  it("checks valid dates, duplicate requests, access, inclusive overlap, and actual return", async () => {
    const { t, lender, borrower, outsider, admin } = actors();
    const listingId = await lender.mutation(api.board.createListing, TOOL);
    const req = { listingId, startDate: TODAY, endDate: TOMORROW };
    await expect(lender.mutation(api.board.requestLoan, req)).rejects.toThrow(
      "already own",
    );
    await expect(
      borrower.mutation(api.board.requestLoan, {
        ...req,
        endDate: "2026-11-31",
      }),
    ).rejects.toThrow("valid");
    await expect(
      borrower.mutation(api.board.requestLoan, {
        ...req,
        endDate: "2026-11-13",
      }),
    ).rejects.toThrow("on or after");

    const id = await borrower.mutation(api.board.requestLoan, req);
    expect(await borrower.mutation(api.board.requestLoan, req)).toBe(id);
    const overlapping = await outsider.mutation(api.board.requestLoan, {
      listingId,
      startDate: TOMORROW,
      endDate: DAY_AFTER,
    });
    await expect(
      borrower.mutation(api.board.decideLoan, { id, decision: "approved" }),
    ).rejects.toThrow("Only the lender");
    await expect(
      outsider.mutation(api.board.returnLoan, { id }),
    ).rejects.toThrow("Only the borrower");

    await lender.mutation(api.board.decideLoan, { id, decision: "approved" });
    await lender.mutation(api.board.decideLoan, { id, decision: "approved" });
    expect(await t.query(api.board.publicListings, {})).toEqual([]);
    expect(
      (await borrower.query(api.board.dashboard, {})).myRequests,
    ).toMatchObject([{ id, status: "approved" }]);
    expect(
      (await lender.query(api.board.dashboard, {})).incomingRequests.map(
        (loan) => loan.id,
      ),
    ).toContain(id);
    expect((await outsider.query(api.board.dashboard, {})).allLoans).toEqual(
      [],
    );
    expect((await admin.query(api.board.dashboard, {})).allLoans).toHaveLength(
      2,
    );

    await expect(
      lender.mutation(api.board.decideLoan, {
        id: overlapping,
        decision: "approved",
      }),
    ).rejects.toThrow("booking during those dates");

    await borrower.mutation(api.board.returnLoan, { id });
    await borrower.mutation(api.board.returnLoan, { id });
    expect(await t.query(api.board.publicListings, {})).toHaveLength(1);
    await lender.mutation(api.board.decideLoan, {
      id: overlapping,
      decision: "approved",
    });
    await expect(
      outsider.mutation(api.board.returnLoan, { id: overlapping }),
    ).rejects.toThrow("has not started");
    const events = await t.run((ctx) => ctx.db.query("outbox").collect());
    expect(
      events.filter((event) => event.loanId === id).map((event) => event.kind),
    ).toEqual(["pending", "approved", "returned"]);
  });

  it("blocks new requests and pending approvals while a tool is overdue", async () => {
    const { t, lender, borrower, outsider } = actors();
    const listingId = await lender.mutation(api.board.createListing, TOOL);
    const overdueLoan = await borrower.mutation(api.board.requestLoan, {
      listingId,
      startDate: TODAY,
      endDate: TODAY,
    });
    const futureRequest = await outsider.mutation(api.board.requestLoan, {
      listingId,
      startDate: TOMORROW,
      endDate: DAY_AFTER,
    });
    await lender.mutation(api.board.decideLoan, {
      id: overdueLoan,
      decision: "approved",
    });
    vi.setSystemTime(new Date(TOMORROW + "T12:00:00Z"));

    await expect(
      borrower.mutation(api.board.requestLoan, {
        listingId,
        startDate: DAY_AFTER,
        endDate: DAY_AFTER,
      }),
    ).rejects.toThrow("booking during those dates");
    await expect(
      lender.mutation(api.board.decideLoan, {
        id: futureRequest,
        decision: "approved",
      }),
    ).rejects.toThrow("booking during those dates");

    await borrower.mutation(api.board.returnLoan, { id: overdueLoan });
    await lender.mutation(api.board.decideLoan, {
      id: futureRequest,
      decision: "approved",
    });
    expect(
      (await outsider.query(api.board.dashboard, {})).myRequests,
    ).toMatchObject([{ id: futureRequest, status: "approved" }]);
  });

  it("updates the public board when a future loan starts at midnight", async () => {
    const { t, lender, borrower } = actors();
    vi.stubEnv(
      "N8N_WEBHOOK_URL",
      "https://mock.invalid/webhook/lendloop-events",
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 204 })),
    );
    const listingId = await lender.mutation(api.board.createListing, TOOL);
    const id = await borrower.mutation(api.board.requestLoan, {
      listingId,
      startDate: TOMORROW,
      endDate: DAY_AFTER,
    });
    await lender.mutation(api.board.decideLoan, { id, decision: "approved" });
    expect(await t.query(api.board.publicListings, {})).toHaveLength(1);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.query(api.board.publicListings, {})).toEqual([]);
    expect(
      (await borrower.query(api.board.dashboard, {})).listings,
    ).toMatchObject([{ id: listingId, availability: "on-loan" }]);
  });

  it("allows one of two concurrent overlapping approvals", async () => {
    const { lender, borrower, outsider } = actors();
    const listingId = await lender.mutation(api.board.createListing, TOOL);
    const req = { listingId, startDate: TODAY, endDate: TOMORROW };
    const a = await borrower.mutation(api.board.requestLoan, req);
    const b = await outsider.mutation(api.board.requestLoan, req);
    const outcomes = await Promise.allSettled([
      lender.mutation(api.board.decideLoan, { id: a, decision: "approved" }),
      lender.mutation(api.board.decideLoan, { id: b, decision: "approved" }),
    ]);
    expect(
      outcomes.filter((outcome) => outcome.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      outcomes.filter((outcome) => outcome.status === "rejected"),
    ).toHaveLength(1);
  });
});

describe("workflow boundaries", () => {
  it("validates HMAC, timestamps and route-specific JSON, and records delivery once", async () => {
    const { t, borrower } = actors();
    const loanId = await t.mutation(internal.fixtures.overdue, {
      lenderSubject: "lender",
      borrowerSubject: "borrower",
    });

    expect(
      (await t.fetch("/automation/overdue", { method: "POST", body: "{}" }))
        .status,
    ).toBe(401);
    expect(
      (
        await t.fetch("/automation/overdue", {
          ...signedRequest("{}"),
          body: '{"altered":true}',
        })
      ).status,
    ).toBe(401);
    expect(
      (await t.fetch("/automation/overdue", signedRequest("{}", -301))).status,
    ).toBe(401);
    expect(
      (
        await t.fetch(
          "/automation/overdue",
          signedRequest('{"unexpected":true}'),
        )
      ).status,
    ).toBe(400);
    expect(
      (await t.fetch("/automation/reminder-delivered", signedRequest("{}")))
        .status,
    ).toBe(400);
    expect(
      (
        await t.fetch(
          "/automation/reminder-delivered",
          signedRequest('{"reminderId":"invalid-id"}'),
        )
      ).status,
    ).toBe(404);

    const res = await t.fetch("/automation/overdue", signedRequest("{}"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.reminders).toEqual([
      {
        reminderId: expect.any(String),
        loanId,
        recipientId: "borrower",
        dueDate: "2026-11-12",
      },
    ]);

    const repeated = await t.fetch("/automation/overdue", signedRequest("{}"));
    expect(await repeated.json()).toEqual(body);
    const ack = JSON.stringify({ reminderId: body.reminders[0].reminderId });
    expect(
      (await t.fetch("/automation/reminder-delivered", signedRequest(ack)))
        .status,
    ).toBe(200);
    const stamped = (await borrower.query(api.board.dashboard, {}))
      .myRequests[0].lastReminderAt;

    vi.setSystemTime(new Date(TODAY + "T13:00:00Z"));
    expect(
      (await t.fetch("/automation/reminder-delivered", signedRequest(ack)))
        .status,
    ).toBe(200);
    expect(
      (await borrower.query(api.board.dashboard, {})).myRequests[0]
        .lastReminderAt,
    ).toBe(stamped);
    expect(
      await (await t.fetch("/automation/overdue", signedRequest("{}"))).json(),
    ).toEqual({ reminders: [] });

    vi.setSystemTime(new Date(TOMORROW + "T12:00:00Z"));
    const nextDay = await (
      await t.fetch("/automation/overdue", signedRequest("{}"))
    ).json();
    expect(nextDay.reminders[0].reminderId).not.toBe(
      body.reminders[0].reminderId,
    );
    await borrower.mutation(api.board.returnLoan, { id: loanId });
    expect(
      await (await t.fetch("/automation/overdue", signedRequest("{}"))).json(),
    ).toEqual({ reminders: [] });
  });

  it("retries the same minimized webhook event after a transient error", async () => {
    const { t, lender, borrower } = actors();
    vi.stubEnv(
      "N8N_WEBHOOK_URL",
      "https://mock.invalid/webhook/lendloop-events",
    );
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);

    const listingId = await lender.mutation(api.board.createListing, TOOL);
    const id = await borrower.mutation(api.board.requestLoan, {
      listingId,
      startDate: TODAY,
      endDate: TODAY,
    });
    for (const delay of [1, 15_001, 120_001]) {
      await vi.advanceTimersByTimeAsync(delay);
      await t.finishInProgressScheduledFunctions();
    }

    expect(fetch).toHaveBeenCalledTimes(2);
    const events = fetch.mock.calls.map(([, init]) => JSON.parse(init.body));
    expect(events).toEqual([
      {
        eventId: expect.any(String),
        kind: "pending",
        loanId: id,
        recipientId: "lender",
      },
      {
        eventId: events[0].eventId,
        kind: "pending",
        loanId: id,
        recipientId: "lender",
      },
    ]);
    const event = await t.run((ctx) => ctx.db.query("outbox").first());
    expect(event).toMatchObject({ state: "delivered", attempts: 2 });
    expect(event?.lastFailure).toBeUndefined();
  });

  it("recovers a persisted event whose scheduled delivery did not run", async () => {
    const { t, lender, borrower } = actors();
    vi.stubEnv(
      "N8N_WEBHOOK_URL",
      "https://mock.invalid/webhook/lendloop-events",
    );
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);

    const listingId = await lender.mutation(api.board.createListing, TOOL);
    const loanId = await borrower.mutation(api.board.requestLoan, {
      listingId,
      startDate: TODAY,
      endDate: TODAY,
    });
    const orphanEventId = await t.run((ctx) =>
      ctx.db.insert("outbox", {
        loanId,
        kind: "approved",
        recipientSubject: "borrower",
        state: "queued",
        nextAttemptAt: Date.now(),
        attempts: 0,
      }),
    );

    await t.mutation(internal.outbox.recoverDue, {});
    await vi.advanceTimersByTimeAsync(1);
    await t.finishInProgressScheduledFunctions();

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await t.run((ctx) => ctx.db.get(orphanEventId))).toMatchObject({
      state: "delivered",
      attempts: 1,
    });
  });

  it("records an exhausted delivery after four failed attempts", async () => {
    const { t, lender, borrower } = actors();
    vi.stubEnv(
      "N8N_WEBHOOK_URL",
      "https://mock.invalid/webhook/lendloop-events",
    );
    const fetch = vi
      .fn()
      .mockImplementation(async () => new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const listingId = await lender.mutation(api.board.createListing, TOOL);
      await borrower.mutation(api.board.requestLoan, {
        listingId,
        startDate: TODAY,
        endDate: TODAY,
      });
      for (const delay of [1, 15_001, 30_001, 60_001]) {
        await vi.advanceTimersByTimeAsync(delay);
        await t.finishInProgressScheduledFunctions();
      }

      expect(fetch).toHaveBeenCalledTimes(4);
      expect(
        await t.run((ctx) => ctx.db.query("outbox").first()),
      ).toMatchObject({
        state: "failed",
        attempts: 4,
        lastFailure: "Webhook returned HTTP 503.",
      });
      expect(error).toHaveBeenCalledWith(
        "LendLoop delivery exhausted",
        expect.objectContaining({ attempt: 4 }),
      );
    } finally {
      error.mockRestore();
    }
  });
});
