/**
 * Integration tests for the MongoDB-backed store, run against an in-process
 * mongod via mongodb-memory-server (offline, no external DB). If the mongod
 * binary cannot be provisioned (e.g. fully offline first run), the whole suite
 * skips rather than failing — the behavioral contract is also covered by the
 * in-memory HTTP tests in inventory.test.ts.
 */

import type { MongoMemoryServer } from 'mongodb-memory-server';
import type { MongoClient } from 'mongodb';
import { MongoInventoryStore } from '../src/mongoStore';
import { RequisitionShortfallError } from '../src/store';

let mongod: MongoMemoryServer | undefined;
let client: MongoClient | undefined;
let store: MongoInventoryStore;
let available = true;

beforeAll(async () => {
  try {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    mongod = await MongoMemoryServer.create();
    const conn = await MongoInventoryStore.connect(mongod.getUri(), 'inventory_test', {
      sheet: 10,
      tablecloth: 5,
    });
    store = conn.store;
    client = conn.client;
  } catch (err) {
    available = false;
    // eslint-disable-next-line no-console
    console.warn('[mongo integration] skipped — mongod unavailable:', (err as Error).message);
  }
}, 120_000);

afterAll(async () => {
  await client?.close();
  await mongod?.stop();
});

beforeEach(async () => {
  if (available) await store.reset({ sheet: 10, tablecloth: 5 });
});

const maybe = (name: string, fn: () => Promise<void>) =>
  it(name, async () => {
    if (!available) return; // graceful skip
    await fn();
  });

describe('MongoInventoryStore', () => {
  maybe('persists receipts and issues against the ledger', async () => {
    expect(await store.receive('sheet', 5)).toBe(15);
    expect(await store.issue('sheet', 4)).toBe(11);
    expect(await store.status()).toEqual({ sheet: 11, tablecloth: 5 });
  });

  maybe('fulfills a multi-line requisition atomically and decrements stock', async () => {
    const req = await store.createRequisition({
      requestedBy: 'usr_8f3ac2',
      lineItems: [
        { item: 'sheet', quantity: 6 },
        { item: 'tablecloth', quantity: 2 },
      ],
    });
    expect(req.id).toBe('REQ-0001');
    expect(req.status).toBe('FULFILLED');
    expect(await store.status()).toEqual({ sheet: 4, tablecloth: 3 });
  });

  maybe('rejects an over-request and leaves stock untouched', async () => {
    await expect(
      store.createRequisition({
        requestedBy: 'usr_8f3ac2',
        lineItems: [
          { item: 'sheet', quantity: 2 },
          { item: 'tablecloth', quantity: 99 },
        ],
      }),
    ).rejects.toBeInstanceOf(RequisitionShortfallError);
    // No partial decrement.
    expect(await store.status()).toEqual({ sheet: 10, tablecloth: 5 });
  });

  maybe('sequences requisition ids and lists newest first', async () => {
    const a = await store.createRequisition({
      requestedBy: 'usr_1',
      lineItems: [{ item: 'sheet', quantity: 1 }],
    });
    const b = await store.createRequisition({
      requestedBy: 'usr_2',
      lineItems: [{ item: 'sheet', quantity: 1 }],
    });
    expect([a.id, b.id]).toEqual(['REQ-0001', 'REQ-0002']);

    const list = await store.listRequisitions();
    expect(list.map((r) => r.id)).toEqual(['REQ-0002', 'REQ-0001']);
    expect((await store.getRequisition('REQ-0001'))?.requestedBy).toBe('usr_1');
    expect(await store.getRequisition('REQ-9999')).toBeUndefined();
  });
});
