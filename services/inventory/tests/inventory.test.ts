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
});
