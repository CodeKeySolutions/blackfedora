import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import type { PlayerState } from '../../shared/src/types.ts';
import { anthropicDrawer } from './art.ts';
import { loadConfig } from './config.ts';
import { createVerificationMailer } from './email.ts';
import { createApp } from './http.ts';
import { createPayments } from './payments.ts';
import { MemoryStore } from './store/memory.ts';
import { SqliteStore } from './store/sqlite.ts';

// Host environment variables take precedence over values in .env.
try {
  loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url))); // @ts-ignore
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

// Load existing players from JSON file when using memory store
const playerFile = new URL('../players.json', import.meta.url);
let existingPlayers: Map<string, PlayerState> | undefined = undefined;
try {
  const content = await import('node:fs').then(fs => fs.promises.readFile(playerFile, 'utf8'));
  if (content) {
    // JSON parse returns an array of [uid, player] pairs
    const jsonPlayers: [string, PlayerState][] = JSON.parse(content);
    existingPlayers = new Map(jsonPlayers);
  }
} catch {
  // If file doesn't exist or can't be read, leave as undefined
}

const cfg = loadConfig();

const verificationMailer = createVerificationMailer({
  apiKey: cfg.resendApiKey,
  from: cfg.emailFrom,
  publicUrl: cfg.publicUrl,
  production: process.env.NODE_ENV === 'production',
});

const store = cfg.store === 'memory' ? new MemoryStore() : new SqliteStore(cfg.dbFile);

const app = createApp({
  store,
  verificationMailer,
  clientDir: cfg.clientDir,
  trustProxy: cfg.trustProxy,
  ga4MeasurementId: cfg.ga4MeasurementId,
  googleTagId: cfg.googleTagId,
  gtmContainerId: cfg.gtmContainerId,
  loadredditPixel: cfg.loadredditPixel,
  adsensePublisherId: cfg.adsensePublisherId,
  googleCmpScriptUrl: cfg.googleCmpScriptUrl,
  payments: createPayments({
    secretKey: cfg.stripeSecretKey,
    webhookSecret: cfg.stripeWebhookSecret,
    publicUrl: cfg.publicUrl,
    currency: cfg.storeCurrency,
  }),
  artDrawer: cfg.anthropicKey ? anthropicDrawer(cfg.anthropicKey, cfg.anthropicModel) : null,
});

app.server.listen(cfg.port, cfg.host, async () => {
  console.log(
    `BlackFedora listening on http://localhost:${cfg.port}  (store: ${cfg.store}${cfg.store === 'sqlite' ? ', ' + cfg.dbFile : ''})`,
  );

  // Load existing players into MemoryStore when using STORE=memory
if (cfg.store === 'memory' && existingPlayers && existingPlayers.size > 0) {
  // Convert Map entries to array of [uid, player] pairs for transaction
  const playersArray = Array.from(existingPlayers.entries());
  
  for (const pair of playersArray) {
    await store.tx(async tx => {
      await tx.put('players', pair[0], pair[1]);
    });
    console.log(`Loaded existing player: ${pair[1].name}`);
  }
}

  if (!cfg.anthropicKey)
    console.log('ANTHROPIC_API_KEY not set: the portrait and crest studio is turned off.');
  if (!verificationMailer) console.log('RESEND_API_KEY not set: email verification is turned off.');
  if (!cfg.stripeSecretKey)
    console.log('STRIPE_SECRET_KEY not set: the store shows, but buying gold is turned off.');
  else {
    console.log(
      'Gold store: Stripe ' +
        (/^(sk|rk)_live_/.test(cfg.stripeSecretKey)
          ? 'LIVE mode, real payments'
          : 'test mode, no real money'),
    );
    if (!cfg.stripeWebhookSecret)
      console.log(
        'STRIPE_WEBHOOK_SECRET not set: purchases are only credited when the player returns from Checkout.',
      );
    if (!cfg.publicUrl)
      console.log(
        'PUBLIC_URL not set: Checkout return links use the address the player browsed to.',
      );
  }
});

let stopping = false;

async function stop(): Promise<void> {
  if (stopping) return;
  stopping = true;
  try {
    // Finish HTTP requests before closing their transactions' storage.
    await app.close();
    await store.close();
    process.exitCode = 0;
  } catch (error) {
    console.error('Shutdown failed', error);
    process.exitCode = 1;
  }
}

process.on('SIGINT', stop);

process.on('SIGTERM', stop);
