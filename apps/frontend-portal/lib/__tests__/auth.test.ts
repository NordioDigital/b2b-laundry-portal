import {
  login,
  toSession,
  toFailure,
  isExpired,
  LOGIN_PATH,
  type Session,
} from "@/lib/auth";

// A minimal fetch stub matching the FetchLike shape the auth client expects.
function stubFetch(status: number, body: unknown, ok?: boolean) {
  const calls: { url: string; init?: any }[] = [];
  const fn = async (url: string, init?: any) => {
    calls.push({ url, init });
    return {
      ok: ok ?? (status >= 200 && status < 300),
      status,
      json: async () => body,
    };
  };
  return { fn, calls };
}

const NOW = 1_700_000_000_000; // fixed clock for deterministic expiry math

describe("toSession", () => {
  it("uses expires_at when provided", () => {
    const s = toSession(
      {
        access_token: "a",
        refresh_token: "r",
        token_type: "bearer",
        expires_at: 1_786_276_000,
        expires_in: 3600,
        user: { id: "u1", email: "x@y.z" },
      },
      NOW,
    );
    expect(s.expiresAt).toBe(1_786_276_000);
    expect(s.accessToken).toBe("a");
    expect(s.refreshToken).toBe("r");
    expect(s.user?.email).toBe("x@y.z");
  });

  it("derives expiresAt from expires_in when expires_at is absent", () => {
    const s = toSession(
      { access_token: "a", refresh_token: "r", expires_in: 100 },
      NOW,
    );
    expect(s.expiresAt).toBe(Math.floor(NOW / 1000) + 100);
    expect(s.tokenType).toBe("bearer"); // default
  });
});

describe("toFailure", () => {
  it("maps 400 invalid_credentials to invalid", () => {
    const f = toFailure(400, {
      code: 400,
      error_code: "invalid_credentials",
      msg: "Invalid login credentials",
    });
    expect(f.kind).toBe("invalid");
    expect(f.message).toBe("err_invalid");
  });

  it("maps 401 to invalid", () => {
    expect(toFailure(401, {}).kind).toBe("invalid");
  });

  it("maps 429 to rate", () => {
    const f = toFailure(429, { message: "API rate limit exceeded" });
    expect(f.kind).toBe("rate");
    expect(f.message).toBe("err_rate");
  });

  it("falls back to server text / network for unknown 5xx", () => {
    expect(toFailure(500, { error_description: "boom" }).message).toBe("boom");
    expect(toFailure(503, {}).message).toBe("err_network");
  });
});

describe("login", () => {
  it("POSTs to the Kong password-grant path with only Content-Type", async () => {
    const { fn, calls } = stubFetch(200, {
      access_token: "tok",
      refresh_token: "ref",
      expires_in: 3600,
      user: { id: "u1", email: "a@b.c" },
    });
    const res = await login("a@b.c", "pw", {
      fetchImpl: fn as any,
      base: "http://gw:8000",
      nowMs: NOW,
    });
    expect(res.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`http://gw:8000${LOGIN_PATH}`);
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.headers).toEqual({
      "Content-Type": "application/json",
    });
    // The browser must NOT leak the anon apikey — Kong injects it.
    expect(JSON.stringify(calls[0].init.headers)).not.toContain("apikey");
    expect(JSON.parse(calls[0].init.body)).toEqual({
      email: "a@b.c",
      password: "pw",
    });
    if (res.ok) expect(res.session.accessToken).toBe("tok");
  });

  it("returns a typed invalid failure on bad credentials", async () => {
    const { fn } = stubFetch(400, { msg: "Invalid login credentials" });
    const res = await login("a@b.c", "wrong", { fetchImpl: fn as any });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.kind).toBe("invalid");
      expect(res.message).toBe("err_invalid");
    }
  });

  it("returns a network failure when fetch throws", async () => {
    const fn = async () => {
      throw new Error("offline");
    };
    const res = await login("a@b.c", "pw", { fetchImpl: fn as any });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.kind).toBe("network");
  });
});

describe("isExpired", () => {
  const base: Session = {
    accessToken: "a",
    refreshToken: "r",
    expiresAt: Math.floor(NOW / 1000) + 60,
    tokenType: "bearer",
    user: null,
  };
  it("is false before expiry", () => {
    expect(isExpired(base, NOW)).toBe(false);
  });
  it("is true after expiry", () => {
    expect(isExpired(base, NOW + 61_000)).toBe(true);
  });
});
