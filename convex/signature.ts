const CLOCK_TOLERANCE_SECONDS = 300;
const MAX_BODY_LENGTH = 4096;

export function webhookSecret() {
  const secret = process.env.LENDLOOP_WEBHOOK_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

function signingKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function signingBytes(timestamp: string, body: string) {
  return new TextEncoder().encode(timestamp + "." + body);
}

export async function signBody(secret: string, body: string) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const bytes = await crypto.subtle.sign(
    "HMAC",
    await signingKey(secret),
    signingBytes(timestamp, body),
  );
  const signature = Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

  return {
    "X-LendLoop-Timestamp": timestamp,
    "X-LendLoop-Signature": signature,
  };
}

export async function verifyBody(
  secret: string,
  request: Request,
  body: string,
) {
  if (body.length > MAX_BODY_LENGTH) return false;

  const timestamp = request.headers.get("x-lendloop-timestamp");
  const signature = request.headers.get("x-lendloop-signature");
  if (
    !timestamp ||
    !/^\d{1,12}$/.test(timestamp) ||
    !signature ||
    !/^[a-f0-9]{64}$/.test(signature)
  ) {
    return false;
  }

  if (
    Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) >
    CLOCK_TOLERANCE_SECONDS
  )
    return false;

  const bytes = new Uint8Array(32);
  for (let index = 0; index < bytes.length; index++) {
    bytes[index] = Number.parseInt(
      signature.slice(index * 2, index * 2 + 2),
      16,
    );
  }
  return crypto.subtle.verify(
    "HMAC",
    await signingKey(secret),
    bytes,
    signingBytes(timestamp, body),
  );
}
