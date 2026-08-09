import { createApp } from './app';
import { MongoInventoryStore } from './mongoStore';

const PORT = Number(process.env.PORT ?? 3002);
const MONGO_URL = process.env.MONGO_URL ?? 'mongodb://inventory-db:27017';
const MONGO_DB = process.env.MONGO_DB ?? 'inventory';

async function main(): Promise<void> {
  // Seed the ledger only on first boot (idempotent — ignored if it exists).
  const { store, client } = await MongoInventoryStore.connect(MONGO_URL, MONGO_DB, {
    sheet: 100,
    tablecloth: 40,
  });
  console.log(`[inventory-service] connected to MongoDB at ${MONGO_URL}/${MONGO_DB}`);

  const app = createApp(store);
  const server = app.listen(PORT, () => {
    console.log(`[inventory-service] listening on :${PORT}`);
  });

  // Close the Mongo connection cleanly on shutdown.
  const shutdown = async () => {
    server.close();
    await client.close();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('[inventory-service] failed to start:', err);
  process.exit(1);
});
