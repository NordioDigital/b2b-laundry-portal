import { createApp } from './app';
import { InventoryStore } from './store';

const PORT = Number(process.env.PORT ?? 3002);

// Seed with a little starting stock so the service is demonstrable on boot.
const store = new InventoryStore({ sheet: 100, tablecloth: 40 });
const app = createApp(store);

app.listen(PORT, () => {
  // Logs use the service namespace for traceability across the compose stack.
  console.log(`[inventory-service] listening on :${PORT}`);
});
