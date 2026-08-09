/**
 * MongoDB-backed implementation of InventoryStorePort.
 *
 * Persistence model (DB `inventory`):
 *   - `stock`        : a SINGLE ledger document { _id: "ledger", sheet, tablecloth }.
 *                      Because it is one document, multi-item decrements are atomic
 *                      via a single conditional update — no transaction required,
 *                      which is what makes requisition fulfillment oversell-proof.
 *   - `requisitions` : one document per generated requisition.
 *   - `counters`     : { _id: "requisition", seq } backing the REQ-#### sequence.
 */

import { Collection, Db, Filter, MongoClient, UpdateFilter } from 'mongodb';
import {
  InsufficientStockError,
  InventoryStorePort,
  LinenItem,
  LINEN_ITEMS,
  Requisition,
  RequisitionInput,
  RequisitionShortfallError,
  Shortfall,
  StockLedger,
} from './store';

const LEDGER_ID = 'ledger';
const REQ_COUNTER_ID = 'requisition';

interface LedgerDoc extends StockLedger {
  _id: string;
}

interface CounterDoc {
  _id: string;
  seq: number;
}

export class MongoInventoryStore implements InventoryStorePort {
  private readonly stock: Collection<LedgerDoc>;
  private readonly requisitions: Collection<Requisition>;
  private readonly counters: Collection<CounterDoc>;

  constructor(private readonly db: Db) {
    this.stock = db.collection<LedgerDoc>('stock');
    this.requisitions = db.collection<Requisition>('requisitions');
    this.counters = db.collection<CounterDoc>('counters');
  }

  /** Connect and return a ready store, seeding the ledger on first boot. */
  static async connect(
    url: string,
    dbName: string,
    seed: Partial<StockLedger> = {},
  ): Promise<{ store: MongoInventoryStore; client: MongoClient }> {
    const client = new MongoClient(url);
    await client.connect();
    const store = new MongoInventoryStore(client.db(dbName));
    await store.ensureSeed(seed);
    return { store, client };
  }

  /** Create the ledger document only if it does not already exist (idempotent). */
  private async ensureSeed(seed: Partial<StockLedger>): Promise<void> {
    await this.stock.updateOne(
      { _id: LEDGER_ID },
      { $setOnInsert: { sheet: 0, tablecloth: 0, ...seed } },
      { upsert: true },
    );
    await this.requisitions.createIndex({ id: 1 }, { unique: true });
  }

  private async readLedger(): Promise<StockLedger> {
    const doc = await this.stock.findOne({ _id: LEDGER_ID });
    return { sheet: doc?.sheet ?? 0, tablecloth: doc?.tablecloth ?? 0 };
  }

  async status(): Promise<StockLedger> {
    return this.readLedger();
  }

  async receive(item: LinenItem, quantity: number): Promise<number> {
    const updated = await this.stock.findOneAndUpdate(
      { _id: LEDGER_ID },
      { $inc: { [item]: quantity } as UpdateFilter<LedgerDoc>['$inc'] },
      { returnDocument: 'after', upsert: true },
    );
    return updated?.[item] ?? quantity;
  }

  async issue(item: LinenItem, quantity: number): Promise<number> {
    // Conditional decrement: only applies if enough stock is present.
    const updated = await this.stock.findOneAndUpdate(
      { _id: LEDGER_ID, [item]: { $gte: quantity } } as Filter<LedgerDoc>,
      { $inc: { [item]: -quantity } as UpdateFilter<LedgerDoc>['$inc'] },
      { returnDocument: 'after' },
    );
    if (!updated) {
      const ledger = await this.readLedger();
      throw new InsufficientStockError(item, quantity, ledger[item]);
    }
    return updated[item];
  }

  async createRequisition(input: RequisitionInput): Promise<Requisition> {
    // Aggregate requested quantities per item so duplicate lines combine.
    const totals = new Map<LinenItem, number>();
    for (const line of input.lineItems) {
      totals.set(line.item, (totals.get(line.item) ?? 0) + line.quantity);
    }

    // Build one conditional update that requires ALL items to have enough
    // stock and decrements them together — atomic at the single-document level.
    const guard: Record<string, unknown> = { _id: LEDGER_ID };
    const dec: Record<string, number> = {};
    for (const [item, qty] of totals) {
      guard[item] = { $gte: qty };
      dec[item] = -qty;
    }

    const updated = await this.stock.findOneAndUpdate(
      guard as Filter<LedgerDoc>,
      { $inc: dec as UpdateFilter<LedgerDoc>['$inc'] },
      { returnDocument: 'after' },
    );

    if (!updated) {
      // Nothing was decremented — report which items fell short.
      const ledger = await this.readLedger();
      const shortfalls: Shortfall[] = [];
      for (const [item, requested] of totals) {
        if (requested > ledger[item]) {
          shortfalls.push({ item, requested, available: ledger[item] });
        }
      }
      throw new RequisitionShortfallError(shortfalls);
    }

    const requisition: Requisition = {
      id: await this.nextRequisitionId(),
      requestedBy: input.requestedBy,
      lineItems: input.lineItems,
      status: 'FULFILLED',
      createdAt: new Date().toISOString(),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    };

    try {
      await this.requisitions.insertOne({ ...requisition });
    } catch (err) {
      // Compensate: the stock was already decremented, so put it back to keep
      // the ledger consistent with the (missing) audit record.
      for (const [item, qty] of totals) {
        await this.stock.updateOne({ _id: LEDGER_ID }, { $inc: { [item]: qty } });
      }
      throw err;
    }

    return requisition;
  }

  private async nextRequisitionId(): Promise<string> {
    const counter = await this.counters.findOneAndUpdate(
      { _id: REQ_COUNTER_ID },
      { $inc: { seq: 1 } },
      { returnDocument: 'after', upsert: true },
    );
    const seq = counter?.seq ?? 1;
    return `REQ-${String(seq).padStart(4, '0')}`;
  }

  async listRequisitions(): Promise<Requisition[]> {
    const docs = await this.requisitions
      .find({}, { projection: { _id: 0 } })
      .sort({ createdAt: -1, id: -1 })
      .toArray();
    return docs as Requisition[];
  }

  async getRequisition(id: string): Promise<Requisition | undefined> {
    const doc = await this.requisitions.findOne({ id }, { projection: { _id: 0 } });
    return (doc as Requisition | null) ?? undefined;
  }

  /** Reset all inventory state (used by integration tests). */
  async reset(initial: Partial<StockLedger> = {}): Promise<void> {
    await this.requisitions.deleteMany({});
    await this.counters.deleteMany({});
    await this.stock.updateOne(
      { _id: LEDGER_ID },
      { $set: { sheet: 0, tablecloth: 0, ...initial } },
      { upsert: true },
    );
  }
}

// Re-export for callers that only need the item vocabulary.
export { LINEN_ITEMS };
