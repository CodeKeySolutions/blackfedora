import { loadConfig } from './config.ts';
import { createApp } from './http.ts';
import { MemoryStore } from './store/memory.ts';
import { SqliteStore } from './store/sqlite.ts';
import { anthropicDrawer } from './art.ts';

const cfg = loadConfig();
const store = cfg.store === 'memory' ? new MemoryStore() : new SqliteStore(cfg.dbFile);
const app = createApp({
  store,
  clientDir: cfg.clientDir,
  trustProxy: cfg.trustProxy,
  artDrawer: cfg.anthropicKey ? anthropicDrawer(cfg.anthropicKey, cfg.anthropicModel) : null,
});
app.server.listen(cfg.port, cfg.host, () => {
  console.log(`BlackFedora listening on http://localhost:${cfg.port}  (store: ${cfg.store}${cfg.store === 'sqlite' ? ', ' + cfg.dbFile : ''})`);
  if (!cfg.anthropicKey) console.log('ANTHROPIC_API_KEY not set: the portrait and crest studio is turned off.');
});
const stop = () => { app.close(); void store.close().then(() => process.exit(0)); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
