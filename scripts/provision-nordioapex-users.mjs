#!/usr/bin/env node
/**
 * provision-nordioapex-users.mjs
 * Owned by: devops-engineer (scripts/). DEVELOPMENT ENVIRONMENT ONLY.
 *
 * Provisions the b2b-laundry-portal RBAC + test users in NordioApex IAM, using
 * the NordioApex Admin API (docs/NordioApex_postman_collection.json).
 *
 * WHO RUNS THIS: you (the PM / IAM admin). DevOps authored it but MUST NOT run
 * it — creating accounts and using the admin key are yours to execute.
 *
 * SECRETS: the admin key is read from the env var NORDIOAPEX_ADMIN_KEY and is
 * NEVER hardcoded, logged, or written to disk. User passwords are GENERATED at
 * runtime (crypto) on your machine and printed ONCE to stdout so you can capture
 * them — they are not stored by this script. Redirect stdout to a file yourself
 * if you want to keep them, and treat that file as a secret (do not commit it).
 *
 *   export NORDIOAPEX_ADMIN_KEY=****            # your key, in YOUR shell only
 *   node scripts/provision-nordioapex-users.mjs # dry-run summary first
 *   node scripts/provision-nordioapex-users.mjs --apply   # actually provision
 *
 * Optional env:
 *   NORDIOAPEX_BASE_URL   (default http://localhost:4000  — direct to NordioApex)
 *   ORG_ID                (default the enrolled b2b org id below)
 *   EMAIL_DOMAIN          (default nordio.test)
 *
 * NOTE ON "via Kong": the Admin API base is :4000 (direct). Routing admin calls
 * through Kong (Rule 1) needs an admin route in config/kong/kong.yml — that's the
 * api-gateway-engineer's file. Until that exists, this targets :4000 directly;
 * set NORDIOAPEX_BASE_URL to the Kong admin route once it's published.
 */

import { randomBytes } from 'node:crypto';

const ADMIN_KEY = process.env.NORDIOAPEX_ADMIN_KEY;
const BASE_URL = process.env.NORDIOAPEX_BASE_URL ?? 'http://localhost:4000';
const ORG_ID = process.env.ORG_ID ?? 'd2cda0f2-cac7-426c-8678-dec1b2d1540f';
const EMAIL_DOMAIN = process.env.EMAIL_DOMAIN ?? 'nordio.test';
const APP_SLUG = 'b2b-laundry-portal';
const APPLY = process.argv.includes('--apply');

// Dry-run makes no API calls, so it needs no key — only --apply does.
if (APPLY && !ADMIN_KEY) {
  console.error('ERROR: set NORDIOAPEX_ADMIN_KEY in your shell before running --apply.');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// RBAC design for b2b-laundry-portal.
// enforced:true  = a permission the code actually checks TODAY (inventory svc).
// enforced:false = forward-looking placeholder for services not yet built; it
//                  will exist in NordioApex but nothing enforces it until that
//                  service ships. Adjust freely — this is the single knob.
// ---------------------------------------------------------------------------
const PERMISSIONS = [
  { key: 'inventory:read',     description: 'View inventory stock & requisitions', enforced: true },
  { key: 'inventory:write',    description: 'Mutate inventory stock',              enforced: true },
  { key: 'requisition:create', description: 'Create a linen requisition',          enforced: true },
  // placeholders (services not yet built) — safe to keep or trim:
  { key: 'logistics:read',     description: 'View delivery routes/dispatch',       enforced: false },
  { key: 'logistics:write',    description: 'Manage delivery routes/dispatch',     enforced: false },
  { key: 'delivery:update',    description: 'Update delivery status (driver)',     enforced: false },
  { key: 'laundry:operate',    description: 'Operate wash lifecycle',              enforced: false },
  { key: 'contract:read',      description: 'View client contracts',               enforced: false },
  { key: 'admin:portal',       description: 'Portal administration',               enforced: false },
];

const ROLES = [
  { key: 'client-user',            name: 'Client-User',            permissions: ['inventory:read', 'requisition:create'] },
  { key: 'client-admin',           name: 'Client-Admin',           permissions: ['inventory:read', 'inventory:write', 'requisition:create', 'contract:read'] },
  { key: 'portal-admin',           name: 'Portal-admin',           permissions: ['inventory:read', 'inventory:write', 'requisition:create', 'admin:portal'] },
  { key: 'platform-owner',         name: 'Platform-Owner',         permissions: PERMISSIONS.map((p) => p.key) }, // also granted via /platform-owners
  { key: 'administration-manager', name: 'Administration-Manager', permissions: ['inventory:read', 'inventory:write', 'requisition:create', 'contract:read', 'admin:portal'] },
  { key: 'logistics-coordinator',  name: 'Logistics-Cordinator',   permissions: ['inventory:read', 'logistics:read', 'logistics:write'] },
  { key: 'wash-plant',             name: 'Wash-Plant',             permissions: ['inventory:read', 'inventory:write', 'laundry:operate'] },
  { key: 'truck-drivers',          name: 'Truck-Drivers',          permissions: ['inventory:read', 'delivery:update'] },
];

// 10 test users across the 8 roles (client-user & truck-drivers get 2 each).
const USERS = [
  { role: 'client-user',            local: 'client-user1' },
  { role: 'client-user',            local: 'client-user2' },
  { role: 'client-admin',           local: 'client-admin1' },
  { role: 'portal-admin',           local: 'portal-admin1' },
  { role: 'platform-owner',         local: 'platform-owner1', platformOwner: true },
  { role: 'administration-manager', local: 'admin-manager1' },
  { role: 'logistics-coordinator',  local: 'logistics1' },
  { role: 'wash-plant',             local: 'washplant1' },
  { role: 'truck-drivers',          local: 'driver1' },
  { role: 'truck-drivers',          local: 'driver2' },
];

// ---------------------------------------------------------------------------
const strongPassword = () => randomBytes(15).toString('base64url'); // ~20 chars
const pickId = (o) => o?.id ?? o?.userId ?? o?.roleId ?? o?.permissionId ?? o?.appId ?? o?.uuid ?? null;

async function api(method, path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { 'x-admin-key': ADMIN_KEY, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
  if (!res.ok) {
    const err = new Error(`${method} ${path} -> ${res.status} ${text?.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

async function resolveAppId() {
  const apps = await api('GET', `/orgs/${ORG_ID}/apps`);
  const list = Array.isArray(apps) ? apps : apps.items ?? apps.apps ?? [];
  const existing = list.find((a) => a.slug === APP_SLUG);
  if (existing) return pickId(existing);
  const created = await api('POST', `/orgs/${ORG_ID}/apps`, { slug: APP_SLUG, name: 'B2B Laundry Portal' });
  return pickId(created);
}

async function main() {
  console.log(`\nNordioApex provisioning — ${APPLY ? 'APPLY' : 'DRY-RUN (no changes; pass --apply to execute)'}`);
  console.log(`  base=${BASE_URL}  org=${ORG_ID}  app=${APP_SLUG}  emailDomain=${EMAIL_DOMAIN}`);
  console.log(`  ${PERMISSIONS.length} permissions, ${ROLES.length} roles, ${USERS.length} users\n`);

  if (!APPLY) {
    console.log('Would create these users (passwords generated at --apply time):');
    for (const u of USERS) console.log(`  ${u.local}@${EMAIL_DOMAIN}  ->  role ${u.role}${u.platformOwner ? '  (+platform-owner grant)' : ''}`);
    console.log('\nRole → permission sets:');
    for (const r of ROLES) console.log(`  ${r.name}: ${r.permissions.join(', ')}`);
    console.log('\nEnforced-today permissions:', PERMISSIONS.filter((p) => p.enforced).map((p) => p.key).join(', '));
    console.log('Placeholder (not yet enforced):', PERMISSIONS.filter((p) => !p.enforced).map((p) => p.key).join(', '));
    console.log('\nRe-run with --apply to provision. Ensure the Custom Access Token Hook is enabled in NordioApex so tokens carry apps[].');
    return;
  }

  const appId = await resolveAppId();
  console.log(`app id: ${appId}`);

  // permissions
  const permId = {};
  for (const p of PERMISSIONS) {
    const r = await api('POST', `/apps/${appId}/permissions`, { key: p.key, description: p.description });
    permId[p.key] = pickId(r);
    console.log(`  permission ${p.key} -> ${permId[p.key]}`);
  }

  // roles + attach permissions
  const roleId = {};
  for (const role of ROLES) {
    const r = await api('POST', `/apps/${appId}/roles`, { key: role.key, name: role.name });
    roleId[role.key] = pickId(r);
    console.log(`  role ${role.name} -> ${roleId[role.key]}`);
    for (const pk of role.permissions) {
      if (!permId[pk]) { console.warn(`    ! unknown permission ${pk}`); continue; }
      await api('POST', `/roles/${roleId[role.key]}/permissions`, { permissionId: permId[pk] });
    }
  }

  // users + membership + assignment + platform-owner
  const results = [];
  for (const u of USERS) {
    const email = `${u.local}@${EMAIL_DOMAIN}`;
    const password = strongPassword();
    const created = await api('POST', '/users', { email, password });
    const userId = pickId(created);
    await api('POST', `/orgs/${ORG_ID}/members`, { userId, orgRole: 'member' });
    await api('POST', `/apps/${appId}/assignments`, { userId, roleId: roleId[u.role] });
    if (u.platformOwner) await api('POST', '/platform-owners', { userId });
    results.push({ email, password, role: u.role, userId });
    console.log(`  user ${email} (${u.role}) -> ${userId}`);
  }

  console.log('\n================  TEST USER CREDENTIALS (shown once — capture now)  ================');
  console.log('email'.padEnd(34), 'role'.padEnd(24), 'password');
  for (const r of results) console.log(r.email.padEnd(34), r.role.padEnd(24), r.password);
  console.log('====================================================================================');
  console.log('\nFor the live-login E2E, pick one user and set (in YOUR shell / GitHub secret, not in chat):');
  console.log('  E2E_LOGIN_EMAIL=<one email above>   E2E_LOGIN_PASSWORD=<its password>');
  console.log('\nVerify a login:  POST http://localhost:8000/auth/v1/token?grant_type=password  {email,password}');
}

main().catch((e) => { console.error('\nFAILED:', e.message); process.exit(1); });
