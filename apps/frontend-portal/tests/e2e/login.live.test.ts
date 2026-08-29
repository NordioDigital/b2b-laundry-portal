/**
 * LIVE end-to-end login test — positive path, through the Kong API Gateway.
 *
 * This is the counterpart to lib/__tests__/auth.test.ts (which unit-tests the
 * failure/parsing logic with an injected fetch and NO network). This suite hits
 * the REAL gateway with a REAL seeded credential and proves:
 *   1. password-grant login returns 200 + a JWT
 *   2. the JWT carries the app/permission claims (i.e. the Supabase Custom
 *      Access Token Hook is enabled)
 *   3. that token is accepted downstream (GET /api/v1/inventory -> 200),
 *      and a request with NO token is rejected at the edge (401)
 *
 * CREDENTIAL HANDLING (why this is safe to automate):
 * The password is NEVER hardcoded, printed, or committed. It is injected into
 * the runtime environment as a secret by DevOps (env/secrets owner) and read
 * here from process.env only. If the credential env is absent, the whole suite
 * SKIPS (so CI without secrets stays green and local runs don't fail blindly).
 *
 * Env contract (final var names to be confirmed with DevOps):
 *   GATEWAY_URL        - gateway base; defaults to http://localhost:8000 on the
 *                        host, or e.g. http://kong-gateway:8000 inside the
 *                        Docker network. Set by the run environment.
 *   E2E_LOGIN_EMAIL    - seeded test-user email
 *   E2E_LOGIN_PASSWORD - seeded test-user password (secret; injected, not typed)
 *
 * Run:  npm run test:e2e     (see package.json / jest.e2e.config.mjs)
 */

import { login, type Session } from "@/lib/auth";

const GATEWAY_URL = (process.env.GATEWAY_URL ?? "http://localhost:8000").replace(
  /\/$/,
  "",
);
const EMAIL = process.env.E2E_LOGIN_EMAIL;
const PASSWORD = process.env.E2E_LOGIN_PASSWORD;

const haveCreds = Boolean(EMAIL && PASSWORD);

// Gate: skip the whole suite unless a credential was injected into the env.
const describeLive = haveCreds ? describe : describe.skip;

if (!haveCreds) {
  // eslint-disable-next-line no-console
  console.warn(
    "[login.live] SKIPPED — set E2E_LOGIN_EMAIL and E2E_LOGIN_PASSWORD " +
      "(injected as env secrets by DevOps) to run the live login E2E.",
  );
}

/** Decode a JWT payload (middle segment) without verifying — for claim inspection only. */
function decodeJwtPayload(token: string): Record<string, unknown> {
  const seg = token.split(".")[1];
  if (!seg) throw new Error("malformed JWT: no payload segment");
  const b64 = seg.replace(/-/g, "+").replace(/_/g, "/");
  const json = Buffer.from(b64, "base64").toString("utf8");
  return JSON.parse(json) as Record<string, unknown>;
}

describeLive("live login through Kong (positive path)", () => {
  let session: Session;

  it("1) password-grant login returns 200 + a JWT", async () => {
    const result = await login(EMAIL as string, PASSWORD as string, {
      base: GATEWAY_URL,
    });

    if (!result.ok) {
      throw new Error(
        `login failed (${result.kind}) via ${GATEWAY_URL} — ` +
          `check the seeded credential and that the gateway is reachable. ` +
          `Message key: ${result.message}`,
      );
    }
    expect(result.ok).toBe(true);
    session = result.session;
    expect(typeof session.accessToken).toBe("string");
    expect(session.accessToken.split(".")).toHaveLength(3); // JWT shape
    expect(session.expiresAt * 1000).toBeGreaterThan(Date.now());
  });

  it("2) the JWT carries app/permission claims (Custom Access Token Hook enabled)", () => {
    const claims = decodeJwtPayload(session.accessToken);
    // Diagnostic (no secret content): show which claim keys are present.
    // eslint-disable-next-line no-console
    console.log("[login.live] token claim keys:", Object.keys(claims).join(", "));

    const hasAppClaims =
      "apps" in claims || "permissions" in claims || "app_metadata" in claims;
    expect(
      hasAppClaims,
      // Actionable failure instead of a downstream mystery 403:
      "Token has no apps/permissions claims — enable the Supabase Custom Access " +
        "Token Hook so the inventory service can authorize this user.",
    ).toBe(true);
  });

  it("3) token is accepted downstream: GET /api/v1/inventory -> 200", async () => {
    const res = await fetch(`${GATEWAY_URL}/api/v1/inventory`, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    if (res.status === 403) {
      throw new Error(
        "Login succeeded and Kong accepted the token, but the inventory service " +
          "returned 403 — the JWT is missing the required permissions claim. " +
          "Enable the Custom Access Token Hook / grant inventory:read to this user.",
      );
    }
    expect(res.status).toBe(200);
  });

  it("4) request with NO token is rejected at the edge (401)", async () => {
    const res = await fetch(`${GATEWAY_URL}/api/v1/inventory`);
    expect(res.status).toBe(401);
  });
});
