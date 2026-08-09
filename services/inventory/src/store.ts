/**
 * Inventory storage contract and the in-memory implementation.
 *
 * Per the architecture guardrails, inventory state is owned natively by this
 * microservice (inventory_schema boundary). Two implementations of
 * InventoryStorePort exist: this in-memory store (fast, offline — used by the
 * HTTP tests and as a local fallback) and the MongoDB-backed store in
 * ./mongoStore.ts (used in the running service). The methods are async so both
 * implementations share one interface.
 */

export type LinenItem = 'sheet' | 'tablecloth';

export const LINEN_ITEMS: readonly LinenItem[] = ['sheet', 'tablecloth'];

export function isLinenItem(value: unknown): value is LinenItem {
  return typeof value === 'string' && (LINEN_ITEMS as readonly string[]).includes(value);
}

/** Clean-stock quantity per linen item. */
export type StockLedger = Record<LinenItem, number>;

/**
 * Storage contract shared by the in-memory and MongoDB implementations.
 * All methods are async so the same interface fits a real database.
 */
export interface InventoryStorePort {
  status(): Promise<StockLedger>;
  receive(item: LinenItem, quantity: number): Promise<number>;
  issue(item: LinenItem, quantity: number): Promise<number>;
  createRequisition(input: RequisitionInput): Promise<Requisition>;
  listRequisitions(): Promise<Requisition[]>;
  getRequisition(id: string): Promise<Requisition | undefined>;
  reset(initial?: Partial<StockLedger>): Promise<void>;
}

/** A single requested line within a requisition. */
export interface RequisitionLine {
  item: LinenItem;
  quantity: number;
}

/** Input the frontend submits (via the gateway) to generate a requisition. */
export interface RequisitionInput {
  /**
   * Identifier of the authenticated user/account that placed the requisition,
   * supplied by the frontend channel (web or mobile app) — e.g. "usr_8f3ac2".
   */
  requestedBy: string;
  lineItems: RequisitionLine[];
  notes?: string;
}

/** A generated, fulfilled requisition record. */
export interface Requisition extends RequisitionInput {
  id: string;
  status: 'FULFILLED';
  createdAt: string;
}

export class InventoryStore implements InventoryStorePort {
  private ledger: StockLedger;
  private requisitions: Requisition[] = [];
  private reqSequence = 0;

  constructor(initial?: Partial<StockLedger>) {
    this.ledger = { sheet: 0, tablecloth: 0, ...initial };
  }

  /** Current clean-stock snapshot. */
  async status(): Promise<StockLedger> {
    return { ...this.ledger };
  }

  /** Increment clean stock as laundered items are received back. */
  async receive(item: LinenItem, quantity: number): Promise<number> {
    this.ledger[item] += quantity;
    return this.ledger[item];
  }

  /**
   * Decrement clean stock as items are issued out. Returns the remaining
   * quantity, or throws InsufficientStockError if the request exceeds stock.
   */
  async issue(item: LinenItem, quantity: number): Promise<number> {
    const available = this.ledger[item];
    if (quantity > available) {
      throw new InsufficientStockError(item, quantity, available);
    }
    this.ledger[item] -= quantity;
    return this.ledger[item];
  }

  /**
   * Generate and fulfill a requisition atomically. Every line is checked
   * against clean stock first; if any line falls short, NOTHING is issued and
   * RequisitionShortfallError is thrown. Otherwise all lines are issued and a
   * persisted requisition record is returned.
   */
  async createRequisition(input: RequisitionInput): Promise<Requisition> {
    // Aggregate quantities per item so duplicate lines are checked together.
    const totals = new Map<LinenItem, number>();
    for (const line of input.lineItems) {
      totals.set(line.item, (totals.get(line.item) ?? 0) + line.quantity);
    }

    const shortfalls: Shortfall[] = [];
    for (const [item, requested] of totals) {
      const available = this.ledger[item];
      if (requested > available) {
        shortfalls.push({ item, requested, available });
      }
    }
    if (shortfalls.length > 0) {
      throw new RequisitionShortfallError(shortfalls);
    }

    // All lines satisfiable — commit the issues.
    for (const [item, requested] of totals) {
      this.ledger[item] -= requested;
    }

    const requisition: Requisition = {
      id: `REQ-${String(++this.reqSequence).padStart(4, '0')}`,
      requestedBy: input.requestedBy,
      lineItems: input.lineItems,
      status: 'FULFILLED',
      createdAt: new Date().toISOString(),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    };
    this.requisitions.push(requisition);
    return requisition;
  }

  /** All generated requisitions, newest first. */
  async listRequisitions(): Promise<Requisition[]> {
    return [...this.requisitions].reverse();
  }

  /** Look up a single requisition by id, or undefined if not found. */
  async getRequisition(id: string): Promise<Requisition | undefined> {
    return this.requisitions.find((r) => r.id === id);
  }

  /** Test/utility helper to reset state. */
  async reset(initial?: Partial<StockLedger>): Promise<void> {
    this.ledger = { sheet: 0, tablecloth: 0, ...initial };
    this.requisitions = [];
    this.reqSequence = 0;
  }
}

/** A per-item shortfall detected while fulfilling a requisition. */
export interface Shortfall {
  item: LinenItem;
  requested: number;
  available: number;
}

export class InsufficientStockError extends Error {
  constructor(
    public readonly item: LinenItem,
    public readonly requested: number,
    public readonly available: number,
  ) {
    super(
      `Insufficient clean stock for "${item}": requested ${requested}, available ${available}`,
    );
    this.name = 'InsufficientStockError';
  }
}

export class RequisitionShortfallError extends Error {
  constructor(public readonly shortfalls: Shortfall[]) {
    const detail = shortfalls
      .map((s) => `${s.item} (requested ${s.requested}, available ${s.available})`)
      .join('; ');
    super(`Requisition cannot be fulfilled — insufficient stock for: ${detail}`);
    this.name = 'RequisitionShortfallError';
  }
}
