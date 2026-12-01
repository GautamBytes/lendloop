// @ts-check

/** @param {string} message @param {(string | undefined)[]} secrets */
export function redactLog(
  message,
  secrets = [process.env.CLERK_SECRET_KEY, process.env.CLERK_TESTING_TOKEN],
) {
  let safe = message.replace(
    /([?&](?:__clerk_testing_token|__clerk_db_jwt|__clerk_ticket|__session|ticket)=)[^&\s"'<>)]*/g,
    "$1[redacted]",
  );
  safe = safe.replace(
    /\beyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,
    "[redacted]",
  );
  for (const secret of secrets) {
    if (secret) safe = safe.split(secret).join("[redacted]");
  }
  return safe;
}
