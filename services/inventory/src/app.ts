import express, { NextFunction, Request, Response } from 'express';
import {
  InsufficientStockError,
  InventoryStore,
  isLinenItem,
  RequisitionInput,
  RequisitionShortfallError,
} from './store';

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

/**
 * Validates a requisition body: { requestedBy, lineItems[], notes? }.
 * Returns a typed RequisitionInput or an error message.
 */
function parseRequisition(body: unknown): RequisitionInput | { error: string } {
  if (typeof body !== 'object' || body === null) {
    return { error: 'Request body must be a JSON object.' };
  }
  const { requestedBy, lineItems, notes } = body as Record<string, unknown>;

  if (typeof requestedBy !== 'string' || requestedBy.trim() === '') {
    return {
      error:
        'Field "requestedBy" must be a non-empty string (authenticated user/account id from the frontend app).',
    };
  }
  if (!Array.isArray(lineItems) || lineItems.length === 0) {
    return { error: 'Field "lineItems" must be a non-empty array.' };
  }
  const parsedLines = [];
  for (const [i, line] of lineItems.entries()) {
    const parsed = parseMutation(line);
    if ('error' in parsed) {
      return { error: `lineItems[${i}]: ${parsed.error}` };
    }
    parsedLines.push(parsed);
  }
  if (notes !== undefined && typeof notes !== 'string') {
    return { error: 'Field "notes", when present, must be a string.' };
  }

  return {
    requestedBy: requestedBy.trim(),
    lineItems: parsedLines,
    ...(notes !== undefined ? { notes } : {}),
  };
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

  // POST requisitions — frontend generates a bundled request for linen.
  // Fulfilled atomically: all lines succeed, or none do (422).
  app.post(`${API_BASE}/requisitions`, (req: Request, res: Response) => {
    const parsed = parseRequisition(req.body);
    if ('error' in parsed) {
      return res.status(400).json({ error: parsed.error });
    }
    try {
      const requisition = store.createRequisition(parsed);
      return res.status(201).json({ requisition, stock: store.status() });
    } catch (err) {
      if (err instanceof RequisitionShortfallError) {
        return res.status(422).json({ error: err.message, shortfalls: err.shortfalls });
      }
      throw err;
    }
  });

  // GET all requisitions (newest first).
  app.get(`${API_BASE}/requisitions`, (_req: Request, res: Response) => {
    res.json({ requisitions: store.listRequisitions() });
  });

  // GET a single requisition by id.
  app.get(`${API_BASE}/requisitions/:id`, (req: Request, res: Response) => {
    const requisition = store.getRequisition(req.params.id);
    if (!requisition) {
      return res.status(404).json({ error: `Requisition "${req.params.id}" not found.` });
    }
    return res.json({ requisition });
  });

  // Fallback error handler.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'Internal inventory service error.' });
  });

  return app;
}
