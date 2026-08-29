/**
 * Gateway auth client.
 *
 * ARCHITECTURE RULE 1: the browser talks ONLY to the Kong API Gateway
 * (http://localhost:8000 in dev). We never call Supabase / a microservice
 * directly and never hardcode a service port. Kong's `auth-routes` proxies to
 * NordioApex (Supabase Auth) and injects the `apikey` header itself — so the
 * browser sends only `Content-Type`. Contract confirmed by the API Gateway
 * Engineer against config/kong/kong.yml.
 */

export const GATEWAY_URL: string =
  process.env.NEXT_PUBLIC_GATEWAY_URL?.replace(/\/$/, "") ||
  "http://localhost:8000";

export const LOGIN_PATH = "/auth/v1/token?grant_type=password";
export const REFRESH_PATH = "/auth/v1/token?grant_type=refresh_token";

export type AuthUser = {
  id: string;
  email?: string;
  role?: string;
  [k: string]: unknown;
};

export type Session = {
  accessToken: string;
  refreshToken: string;
  /** Absolute expiry, epoch seconds. */
  expiresAt: number;
  tokenType: string;
  user: AuthUser | null;
};

export type LoginResult =
  | { ok: true; session: Session }
  | { ok: false; kind: "invalid" | "rate" | "network" | "unknown"; message: string };

const SESSION_KEY = "tvs.session";

/** Raw success body shape returned by GoTrue (via Kong). */
type GoTrueSuccess = {
  access_token: string;
  refresh_token: string;
  token_type?: string;
  expires_in?: number;
  expires_at?: number;
  user?: AuthUser;
};

/**
 * Pure: turn a raw GoTrue success body into our Session, computing an absolute
 * `expiresAt` if only `expires_in` was returned. `nowMs` is injectable for tests.
 */
export function toSession(body: GoTrueSuccess, nowMs: number = Date.now()): Session {
  const expiresAt =
    typeof body.expires_at === "number"
      ? body.expires_at
      : Math.floor(nowMs / 1000) + (body.expires_in ?? 3600);
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    expiresAt,
    tokenType: body.token_type ?? "bearer",
    user: body.user ?? null,
  };
}

/**
 * Pure: map an HTTP status + parsed JSON error body to a typed failure.
 * GoTrue is inconsistent across versions, so we read `msg` /
 * `error_description` / `error` defensively.
 */
export function toFailure(
  status: number,
  body: unknown,
): Extract<LoginResult, { ok: false }> {
  const b = (body ?? {}) as Record<string, unknown>;
  const serverMsg =
    (typeof b.msg === "string" && b.msg) ||
    (typeof b.error_description === "string" && b.error_description) ||
    (typeof b.error === "string" && b.error) ||
    "";

  if (status === 429) {
    return { ok: false, kind: "rate", message: "err_rate" };
  }
  if (status === 400 || status === 401) {
    return { ok: false, kind: "invalid", message: "err_invalid" };
  }
  return {
    ok: false,
    kind: "unknown",
    message: serverMsg || "err_network",
  };
}

type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

/**
 * Perform the password-grant login through Kong. `fetchImpl` and `nowMs` are
 * injectable so this is unit-testable without a network or a browser.
 */
export async function login(
  email: string,
  password: string,
  opts: { fetchImpl?: FetchLike; base?: string; nowMs?: number } = {},
): Promise<LoginResult> {
  const base = (opts.base ?? GATEWAY_URL).replace(/\/$/, "");
  const doFetch = (opts.fetchImpl ?? (fetch as unknown as FetchLike));

  let res: Awaited<ReturnType<FetchLike>>;
  try {
    res = await doFetch(`${base}${LOGIN_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return { ok: false, kind: "network", message: "err_network" };
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) return toFailure(res.status, body);
  return { ok: true, session: toSession(body as GoTrueSuccess, opts.nowMs) };
}

// ---------------------------------------------------------------------------
// Browser session persistence. localStorage is used for dev simplicity; a
// production hardening step would move to an httpOnly cookie set by a server
// route to defend against XSS token theft (flagged in the handoff notes).
// ---------------------------------------------------------------------------

export function saveSession(session: Session): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    /* storage unavailable — session simply won't persist across reloads */
  }
}

export function loadSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function isExpired(session: Session, nowMs: number = Date.now()): boolean {
  return session.expiresAt * 1000 <= nowMs;
}
