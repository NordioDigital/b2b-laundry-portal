import request from 'supertest';
import { createApp } from '../src/app';
import { InventoryStore } from '../src/store';

// The service decodes (Kong-verified) token claims, so tests craft tokens
// carrying the permissions under test. Signature is irrelevant here — Kong owns
// verification; the service is only reachable through Kong.
const ALL_PERMS = ['inventory:read', 'inventory:write', 'requisition:create'];

function makeToken(opts: { sub?: string; permissions?: string[]; slug?: string } = {}): string {
  const { sub = 'usr_test', permissions = [], slug = 'b2b-laundry-portal' } = opts;
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const header = b64({ alg: 'ES256', typ: 'JWT' });
  const payload = b64({
    sub,
    email: `${sub}@nordio.se`,
    iss: 'https://vnnpiyqfoftecrtandsq.supabase.co/auth/v1',
    apps: [{ slug, roles: ['admin'], permissions }],
  });
  return `${header}.${payload}.signature`;
}

const bearer = (t: string) => ['Authorization', `Bearer ${t}`] as const;
const admin = () => makeToken({ permissions: ALL_PERMS });
const readOnly = () => makeToken({ permissions: ['inventory:read'] });

describe('inventory-service', () => {
  let store: InventoryStore;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    store = new InventoryStore({ sheet: 10, tablecloth: 5 });
    app = createApp(store);
  });

  describe('authentication & authorization', () => {
    it('rejects requests without a bearer token (401)', async () => {
      const res = await request(app).get('/api/v1/inventory/status');
      expect(res.status).toBe(401);
    });

    it('rejects a token missing the required permission (403)', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/issues')
        .set(...bearer(readOnly())) // has read, not write
        .send({ item: 'sheet', quantity: 1 });
      expect(res.status).toBe(403);
    });

    it('leaves /health open (no token needed)', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
    });
  });

  describe('GET /api/v1/inventory/status', () => {
    it('returns the current clean-stock snapshot with inventory:read', async () => {
      const res = await request(app).get('/api/v1/inventory/status').set(...bearer(readOnly()));
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ stock: { sheet: 10, tablecloth: 5 } });
    });
  });

  describe('POST /api/v1/inventory/receipts', () => {
    it('increments clean stock with inventory:write', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/receipts')
        .set(...bearer(admin()))
        .send({ item: 'sheet', quantity: 15 });
      expect(res.status).toBe(201);
      expect(res.body).toEqual({ item: 'sheet', received: 15, cleanStock: 25 });
    });

    it('rejects an unknown item with 400', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/receipts')
        .set(...bearer(admin()))
        .send({ item: 'pillow', quantity: 3 });
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/v1/inventory/issues', () => {
    it('decrements clean stock when sufficient', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/issues')
        .set(...bearer(admin()))
        .send({ item: 'sheet', quantity: 4 });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ item: 'sheet', issued: 4, cleanStock: 6 });
    });

    it('returns 422 when issued quantity exceeds clean stock', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/issues')
        .set(...bearer(admin()))
        .send({ item: 'tablecloth', quantity: 9 });
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ requested: 9, available: 5 });
      const after = await request(app).get('/api/v1/inventory/status').set(...bearer(readOnly()));
      expect(after.body.stock.tablecloth).toBe(5);
    });
  });

  describe('POST /api/v1/inventory/requisitions', () => {
    it('derives requestedBy from the token sub and fulfills atomically', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/requisitions')
        .set(...bearer(makeToken({ sub: 'usr_8f3ac2', permissions: ALL_PERMS })))
        .send({
          lineItems: [
            { item: 'sheet', quantity: 6 },
            { item: 'tablecloth', quantity: 2 },
          ],
          notes: 'Room 204 turnover',
        });
      expect(res.status).toBe(201);
      expect(res.body.requisition).toMatchObject({
        id: 'REQ-0001',
        requestedBy: 'usr_8f3ac2', // from token, not body
        status: 'FULFILLED',
        notes: 'Room 204 turnover',
      });
      expect(res.body.stock).toEqual({ sheet: 4, tablecloth: 3 });
    });

    it('is atomic: 422 and no stock change if any line falls short', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/requisitions')
        .set(...bearer(admin()))
        .send({
          lineItems: [
            { item: 'sheet', quantity: 2 },
            { item: 'tablecloth', quantity: 99 },
          ],
        });
      expect(res.status).toBe(422);
      expect(res.body.shortfalls).toEqual([{ item: 'tablecloth', requested: 99, available: 5 }]);
      const after = await request(app).get('/api/v1/inventory/status').set(...bearer(readOnly()));
      expect(after.body.stock).toEqual({ sheet: 10, tablecloth: 5 });
    });

    it('rejects an empty lineItems array with 400', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/requisitions')
        .set(...bearer(admin()))
        .send({ lineItems: [] });
      expect(res.status).toBe(400);
    });

    it('requires the requisition:create permission (403)', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/requisitions')
        .set(...bearer(readOnly()))
        .send({ lineItems: [{ item: 'sheet', quantity: 1 }] });
      expect(res.status).toBe(403);
    });
  });

  describe('GET /api/v1/inventory/requisitions', () => {
    it('lists generated requisitions and fetches one by id', async () => {
      const created = await request(app)
        .post('/api/v1/inventory/requisitions')
        .set(...bearer(makeToken({ sub: 'usr_204a1b', permissions: ALL_PERMS })))
        .send({ lineItems: [{ item: 'sheet', quantity: 1 }] });
      const id = created.body.requisition.id;

      const list = await request(app)
        .get('/api/v1/inventory/requisitions')
        .set(...bearer(readOnly()));
      expect(list.status).toBe(200);
      expect(list.body.requisitions).toHaveLength(1);

      const one = await request(app)
        .get(`/api/v1/inventory/requisitions/${id}`)
        .set(...bearer(readOnly()));
      expect(one.status).toBe(200);
      expect(one.body.requisition.id).toBe(id);

      const missing = await request(app)
        .get('/api/v1/inventory/requisitions/REQ-9999')
        .set(...bearer(readOnly()));
      expect(missing.status).toBe(404);
    });
  });
});
