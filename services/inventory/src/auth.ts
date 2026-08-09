import { NextFunction, Request, Response } from 'express';

/**
 * Authorization for the inventory service.
 *
 * Kong verifies the JWT signature/expiry at the edge (see config/kong/kong.yml);
 * this service is only reachable through Kong (compose `expose`, not `ports`), so
 * here we DECODE the already-verified token to read its claims. The claims come
 * from NordioApex's Custom Access Token Hook:
 *   sub, email, apps: [{ slug, roles, permissions }]
 */

const APP_SLUG = process.env.APP_SLUG ?? 'b2b-laundry-portal';

export interface AuthContext {
  userId: string;
  email?: string;
  roles: string[];
  permissions: string[];
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

interface AppClaim {
  slug?: string;
  roles?: string[];
  permissions?: string[];
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(json);
    return typeof payload === 'object' && payload !== null ? payload : null;
  } catch {
    return null;
  }
}

/** Populate req.auth from the bearer token; 401 if absent/malformed. */
export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const header = req.header('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) {
    res.status(401).json({ error: 'Missing bearer token.' });
    return;
  }
  const payload = decodeJwtPayload(match[1]);
  if (!payload || typeof payload.sub !== 'string') {
    res.status(401).json({ error: 'Invalid token.' });
    return;
  }

  const apps = Array.isArray(payload.apps) ? (payload.apps as AppClaim[]) : [];
  const app = apps.find((a) => a?.slug === APP_SLUG);

  req.auth = {
    userId: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    roles: app?.roles ?? [],
    permissions: app?.permissions ?? [],
  };
  next();
}

/** Require a specific permission for this app; 403 if the token lacks it. */
export function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    if (!req.auth.permissions.includes(permission)) {
      res.status(403).json({
        error: `Missing required permission: ${permission}`,
        app: APP_SLUG,
      });
      return;
    }
    next();
  };
}
