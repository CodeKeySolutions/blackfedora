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
}
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: Number(env.PORT) || 8788,
    host: env.HOST || '0.0.0.0',
    store: env.STORE === 'memory' ? 'memory' : 'sqlite',
    dbFile: env.DB_FILE || resolve(here, '../data/BlackFedora.sqlite'),
    clientDir: env.CLIENT_DIR || resolve(here, '../../client'),
    anthropicKey: env.ANTHROPIC_API_KEY || '',
    anthropicModel: env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
    trustProxy: env.TRUST_PROXY === '1',
  };
}
