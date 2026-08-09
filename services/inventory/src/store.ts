/**
 * Stateful in-memory tracking structure for clean linen stock.
 *
 * Per the architecture guardrails, inventory state is owned natively by this
 * microservice (inventory_schema boundary). This in-memory store stands in for
 * the MongoDB-backed collection during early development.
 */

export type LinenItem = 'sheet' | 'tablecloth';

export const LINEN_ITEMS: readonly LinenItem[] = ['sheet', 'tablecloth'];

export function isLinenItem(value: unknown): value is LinenItem {
  return typeof value === 'string' && (LINEN_ITEMS as readonly string[]).includes(value);
}

/** Clean-stock quantity per linen item. */
type StockLedger = Record<LinenItem, number>;

export class InventoryStore {
  private ledger: StockLedger;

  constructor(initial?: Partial<StockLedger>) {
    this.ledger = { sheet: 0, tablecloth: 0, ...initial };
  }

  /** Current clean-stock snapshot. */
  status(): StockLedger {
    return { ...this.ledger };
  }

  /** Increment clean stock as laundered items are received back. */
  receive(item: LinenItem, quantity: number): number {
    this.ledger[item] += quantity;
    return this.ledger[item];
  }

  /**
   * Decrement clean stock as items are issued out. Returns the remaining
   * quantity, or throws InsufficientStockError if the request exceeds stock.
   */
  issue(item: LinenItem, quantity: number): number {
    const available = this.ledger[item];
    if (quantity > available) {
      throw new InsufficientStockError(item, quantity, available);
    }
    this.ledger[item] -= quantity;
    return this.ledger[item];
  }

  /** Test/utility helper to reset state. */
  reset(initial?: Partial<StockLedger>): void {
    this.ledger = { sheet: 0, tablecloth: 0, ...initial };
  }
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
