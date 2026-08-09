import request from 'supertest';
import { createApp } from '../src/app';
import { InventoryStore } from '../src/store';

describe('inventory-service', () => {
  let store: InventoryStore;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    store = new InventoryStore({ sheet: 10, tablecloth: 5 });
    app = createApp(store);
  });

  describe('GET /api/v1/inventory/status', () => {
    it('returns the current clean-stock snapshot', async () => {
      const res = await request(app).get('/api/v1/inventory/status');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ stock: { sheet: 10, tablecloth: 5 } });
    });
  });

  describe('POST /api/v1/inventory/receipts', () => {
    it('increments clean stock', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/receipts')
        .send({ item: 'sheet', quantity: 15 });
      expect(res.status).toBe(201);
      expect(res.body).toEqual({ item: 'sheet', received: 15, cleanStock: 25 });
    });

    it('rejects an unknown item with 400', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/receipts')
        .send({ item: 'pillow', quantity: 3 });
      expect(res.status).toBe(400);
    });

    it('rejects a non-positive quantity with 400', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/receipts')
        .send({ item: 'sheet', quantity: 0 });
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/v1/inventory/issues', () => {
    it('decrements clean stock when sufficient', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/issues')
        .send({ item: 'sheet', quantity: 4 });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ item: 'sheet', issued: 4, cleanStock: 6 });
    });

    it('returns 422 when issued quantity exceeds clean stock', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/issues')
        .send({ item: 'tablecloth', quantity: 9 });
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ requested: 9, available: 5 });
      // Stock must be untouched after a rejected issue.
      const after = await request(app).get('/api/v1/inventory/status');
      expect(after.body.stock.tablecloth).toBe(5);
    });
  });

  describe('POST /api/v1/inventory/requisitions', () => {
    it('generates and fulfills a multi-line requisition, decrementing stock', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/requisitions')
        .send({
          requestedBy: 'usr_8f3ac2',
          lineItems: [
            { item: 'sheet', quantity: 6 },
            { item: 'tablecloth', quantity: 2 },
          ],
          notes: 'Room 204 turnover',
        });
      expect(res.status).toBe(201);
      expect(res.body.requisition).toMatchObject({
        id: 'REQ-0001',
        requestedBy: 'usr_8f3ac2',
        status: 'FULFILLED',
        notes: 'Room 204 turnover',
      });
      expect(res.body.stock).toEqual({ sheet: 4, tablecloth: 3 });
    });

    it('is atomic: rejects with 422 and touches no stock if any line falls short', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/requisitions')
        .send({
          requestedBy: 'usr_8f3ac2',
          lineItems: [
            { item: 'sheet', quantity: 2 }, // available
            { item: 'tablecloth', quantity: 99 }, // short
          ],
        });
      expect(res.status).toBe(422);
      expect(res.body.shortfalls).toEqual([
        { item: 'tablecloth', requested: 99, available: 5 },
      ]);
      // Nothing issued — both items unchanged.
      const after = await request(app).get('/api/v1/inventory/status');
      expect(after.body.stock).toEqual({ sheet: 10, tablecloth: 5 });
    });

    it('rejects a missing requestedBy with 400', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/requisitions')
        .send({ lineItems: [{ item: 'sheet', quantity: 1 }] });
      expect(res.status).toBe(400);
    });

    it('rejects an empty lineItems array with 400', async () => {
      const res = await request(app)
        .post('/api/v1/inventory/requisitions')
        .send({ requestedBy: 'usr_8f3ac2', lineItems: [] });
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/v1/inventory/requisitions', () => {
    it('lists generated requisitions and fetches one by id', async () => {
      const created = await request(app)
        .post('/api/v1/inventory/requisitions')
        .send({ requestedBy: 'usr_204a1b', lineItems: [{ item: 'sheet', quantity: 1 }] });
      const id = created.body.requisition.id;

      const list = await request(app).get('/api/v1/inventory/requisitions');
      expect(list.status).toBe(200);
      expect(list.body.requisitions).toHaveLength(1);

      const one = await request(app).get(`/api/v1/inventory/requisitions/${id}`);
      expect(one.status).toBe(200);
      expect(one.body.requisition.id).toBe(id);

      const missing = await request(app).get('/api/v1/inventory/requisitions/REQ-9999');
      expect(missing.status).toBe(404);
    });
  });
});
