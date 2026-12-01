import { describe, expect, it } from "vitest";
import { redactLog } from "../scripts/browser/redact.mjs";

describe("browser report credential safety", () => {
  it("redacts Clerk URL credentials while keeping the failure useful", () => {
    const message =
      "FAPI failed: https://example.invalid/client?version=2026&__clerk_db_jwt=dvb_example&__clerk_testing_token=testing-example (Test ended)";
    const safe = redactLog(message, []);
    expect(safe).not.toContain("dvb_example");
    expect(safe).not.toContain("testing-example");
    expect(safe).toContain("version=2026");
    expect(safe).toContain("Test ended");
  });
  it("redacts known secrets and JWTs outside query strings", () => {
    const safe = redactLog(
      "secret=private-test-value bearer=eyJhbGciOiJub25lIn0.payload.signature",
      ["private-test-value"],
    );
    expect(safe).toBe("secret=[redacted] bearer=[redacted]");
  });
  it("preserves ordinary diagnostics", () => {
    expect(redactLog("Reminder request returned HTTP 503.", [])).toBe(
      "Reminder request returned HTTP 503.",
    );
  });
});
