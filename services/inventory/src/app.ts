import express, { NextFunction, Request, Response } from 'express';
import { authenticate, requirePermission } from './auth';
import {
  InsufficientStockError,
  InventoryStore,
  InventoryStorePort,
  isLinenItem,
  RequisitionLine,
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
 * Validates a requisition body: { lineItems[], notes? }. The requester identity
 * is NOT taken from the body — it is derived from the authenticated token `sub`
 * by the route handler (closes the spoofable-requestedBy gap).
 */
function parseRequisition(
  body: unknown,
): { lineItems: RequisitionLine[]; notes?: string } | { error: string } {
  if (typeof body !== 'object' || body === null) {
    return { error: 'Request body must be a JSON object.' };
  }
  const { lineItems, notes } = body as Record<string, unknown>;

  if (!Array.isArray(lineItems) || lineItems.length === 0) {
    return { error: 'Field "lineItems" must be a non-empty array.' };
  }
  const parsedLines: RequisitionLine[] = [];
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
    lineItems: parsedLines,
    ...(notes !== undefined ? { notes } : {}),
  };
}

/** Wrap an async handler so rejected promises reach the error middleware. */
type AsyncHandler = (req: Request, res: Response) => Promise<unknown>;
function wrap(handler: AsyncHandler) {
  return (req: Request, res: Response, next: NextFunction): void => {
    handler(req, res).catch(next);
  };
}

export function createApp(store: InventoryStorePort = new InventoryStore()): express.Express {
  const app = express();
  app.use(express.json());

  // Liveness probe for the Kong health check / compose stack (unauthenticated).
  app.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'inventory-service' });
  });

  // All inventory routes require a (Kong-verified) authenticated token.
  app.use(API_BASE, authenticate);

  // GET current clean-stock snapshot.
  app.get(
    `${API_BASE}/status`,
    requirePermission('inventory:read'),
    wrap(async (_req, res) => {
      res.json({ stock: await store.status() });
    }),
  );

  // POST receipts — increment clean inventory as laundered items return.
  app.post(
    `${API_BASE}/receipts`,
    requirePermission('inventory:write'),
    wrap(async (req, res) => {
      const parsed = parseMutation(req.body);
      if ('error' in parsed) {
        return res.status(400).json({ error: parsed.error });
      }
      const remaining = await store.receive(parsed.item, parsed.quantity);
      return res.status(201).json({
        item: parsed.item,
        received: parsed.quantity,
        cleanStock: remaining,
      });
    }),
  );

  // POST issues — decrement clean stock; 422 when it would go negative.
  app.post(
    `${API_BASE}/issues`,
    requirePermission('inventory:write'),
    wrap(async (req, res) => {
      const parsed = parseMutation(req.body);
      if ('error' in parsed) {
        return res.status(400).json({ error: parsed.error });
      }
      try {
        const remaining = await store.issue(parsed.item, parsed.quantity);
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
    }),
  );

  // POST requisitions — frontend generates a bundled request for linen.
  // Fulfilled atomically: all lines succeed, or none do (422).
  app.post(
    `${API_BASE}/requisitions`,
    requirePermission('requisition:create'),
    wrap(async (req, res) => {
      const parsed = parseRequisition(req.body);
      if ('error' in parsed) {
        return res.status(400).json({ error: parsed.error });
      }
      try {
        // Identity comes from the verified token, never the request body.
        const requisition = await store.createRequisition({
          ...parsed,
          requestedBy: req.auth!.userId,
        });
        return res.status(201).json({ requisition, stock: await store.status() });
      } catch (err) {
        if (err instanceof RequisitionShortfallError) {
          return res.status(422).json({ error: err.message, shortfalls: err.shortfalls });
        }
        throw err;
      }
    }),
  );

  // GET all requisitions (newest first).
  app.get(
    `${API_BASE}/requisitions`,
    requirePermission('inventory:read'),
    wrap(async (_req, res) => {
      res.json({ requisitions: await store.listRequisitions() });
    }),
  );

  // GET a single requisition by id.
  app.get(
    `${API_BASE}/requisitions/:id`,
    requirePermission('inventory:read'),
    wrap(async (req, res) => {
      const requisition = await store.getRequisition(req.params.id);
      if (!requisition) {
        return res.status(404).json({ error: `Requisition "${req.params.id}" not found.` });
      }
      return res.json({ requisition });
    }),
  );

  // Fallback error handler.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'Internal inventory service error.' });
  });

  return app;
}
