import express, { NextFunction, Request, Response } from 'express';
import { InsufficientStockError, InventoryStore, isLinenItem } from './store';

const API_BASE = '/api/v1/inventory';

/**
 * Validates a { item, quantity } mutation body. Returns a typed value on
 * success or an error message describing the first problem found.
 */
function parseMutation(
  body: unknown,
): { item: 'sheet' | 'tablecloth'; quantity: number } | { error: string } {
  if (typeof body !== 'object' || body === null) {
    return { error: 'Request body must be a JSON object.' };
  }
  const { item, quantity } = body as Record<string, unknown>;

  if (!isLinenItem(item)) {
    return { error: 'Field "item" must be one of: sheet, tablecloth.' };
  }
  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity <= 0) {
    return { error: 'Field "quantity" must be a positive integer.' };
  }
  return { item, quantity };
}

export function createApp(store: InventoryStore = new InventoryStore()): express.Express {
  const app = express();
  app.use(express.json());

  // Liveness probe for the Kong health check / compose stack.
  app.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'inventory-service' });
  });

  // GET current clean-stock snapshot.
  app.get(`${API_BASE}/status`, (_req: Request, res: Response) => {
    res.json({ stock: store.status() });
  });

  // POST receipts — increment clean inventory as laundered items return.
  app.post(`${API_BASE}/receipts`, (req: Request, res: Response) => {
    const parsed = parseMutation(req.body);
    if ('error' in parsed) {
      return res.status(400).json({ error: parsed.error });
    }
    const remaining = store.receive(parsed.item, parsed.quantity);
    return res.status(201).json({
      item: parsed.item,
      received: parsed.quantity,
      cleanStock: remaining,
    });
  });

  // POST issues — decrement clean stock; 422 when it would go negative.
  app.post(`${API_BASE}/issues`, (req: Request, res: Response) => {
    const parsed = parseMutation(req.body);
    if ('error' in parsed) {
      return res.status(400).json({ error: parsed.error });
    }
    try {
      const remaining = store.issue(parsed.item, parsed.quantity);
      return res.status(200).json({
        item: parsed.item,
        issued: parsed.quantity,
        cleanStock: remaining,
      });
    } catch (err) {
      if (err instanceof InsufficientStockError) {
        return res.status(422).json({
          error: err.message,
          item: err.item,
          requested: err.requested,
          available: err.available,
        });
      }
      throw err;
    }
  });

  // Fallback error handler.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'Internal inventory service error.' });
  });

  return app;
}
