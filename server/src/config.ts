import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

export interface Config {
  port: number;
  host: string;
  store: 'sqlite' | 'memory';
  dbFile: string;
  clientDir: string;
  anthropicKey: string;
  anthropicModel: string;
  /** Behind a reverse proxy: take the visitor's address from X-Forwarded-For (TRUST_PROXY=1). */
  trustProxy: boolean;
  /** Stripe Checkout for the gold store. A test key (sk_test_...) never charges real money. */
  stripeSecretKey: string;
  stripeWebhookSecret: string;
  /** The game's public address, used for Checkout's return links (e.g. https://BlackFedora.example). */
  publicUrl: string;
  storeCurrency: string;
}
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const stripeSecretKey = (env.STRIPE_SECRET_KEY || '').trim();
  if (env.NODE_ENV === 'production' && stripeSecretKey && !/^(sk|rk)_live_\S+$/.test(stripeSecretKey)) {
    throw new Error('STRIPE_SECRET_KEY must be a live Stripe secret or restricted key (sk_live_... or rk_live_...) when NODE_ENV=production. Remove it to disable purchases.');
  }
  return {
    port: Number(env.PORT) || 8788,
    host: env.HOST || '0.0.0.0',
    store: env.STORE === 'memory' ? 'memory' : 'sqlite',
    dbFile: env.DB_FILE || resolve(here, '../data/BlackFedora.sqlite'),
    clientDir: env.CLIENT_DIR || resolve(here, '../../client'),
    anthropicKey: env.ANTHROPIC_API_KEY || '',
    anthropicModel: env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
    trustProxy: env.TRUST_PROXY === '1',
    stripeSecretKey,
    stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
    publicUrl: env.PUBLIC_URL || '',
    storeCurrency: env.STORE_CURRENCY || 'usd',
  };
}
