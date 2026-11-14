import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { verifyBody, webhookSecret } from "./signature";

const http = httpRouter();

async function readSignedJson(
  request: Request,
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  const secret = webhookSecret();
  if (!secret) {
    return {
      ok: false,
      response: Response.json(
        { error: "Webhook signing is unavailable." },
        { status: 503 },
      ),
    };
  }

  const body = await request.text();
  if (!(await verifyBody(secret, request, body))) {
    return {
      ok: false,
      response: Response.json({ error: "Invalid signature." }, { status: 401 }),
    };
  }
  try {
    const json: unknown = JSON.parse(body);
    return { ok: true, body: json };
  } catch {
    return {
      ok: false,
      response: Response.json({ error: "Invalid JSON." }, { status: 400 }),
    };
  }
}

function isEmptyObject(body: unknown): body is Record<string, never> {
  return (
    !!body &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    Object.keys(body).length === 0
  );
}

function isReminderAck(body: unknown): body is { reminderId: string } {
  return (
    !!body &&
    typeof body === "object" &&
    "reminderId" in body &&
    Object.keys(body).length === 1 &&
    typeof body.reminderId === "string" &&
    body.reminderId.length > 0 &&
    body.reminderId.length <= 100
  );
}

http.route({
  path: "/automation/overdue",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const verified = await readSignedJson(request);
    if (!verified.ok) return verified.response;
    if (!isEmptyObject(verified.body)) {
      return Response.json(
        { error: "Expected an empty JSON object." },
        { status: 400 },
      );
    }

    const batch = await ctx.runMutation(internal.reminders.listOverdue, {});
    return Response.json(batch);
  }),
});

http.route({
  path: "/automation/reminder-delivered",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const verified = await readSignedJson(request);
    if (!verified.ok) return verified.response;
    if (!isReminderAck(verified.body)) {
      return Response.json(
        { error: "Expected a reminder ID." },
        { status: 400 },
      );
    }

    const acknowledged = await ctx.runMutation(
      internal.reminders.acknowledge,
      verified.body,
    );
    if (!acknowledged)
      return Response.json({ error: "Reminder not found." }, { status: 404 });
    return Response.json({ ok: true });
  }),
});

export default http;
