import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerAccount } from '../src/auth.ts';
import { runModAction } from '../src/moderation/actions.ts';
import { MemoryStore } from '../src/store/memory.ts';
import { SqliteStore } from '../src/store/sqlite.ts';
import type { Store } from '../src/store/types.ts';

const adapters: [string, () => Store][] = [
  ['memory', () => new MemoryStore()],
  ['sqlite', () => new SqliteStore(':memory:')],
];

for (const [adapter, createStore] of adapters) {
  test(`moderation [${adapter}]: a denied IP ban leaves the player and sessions unchanged`, async () => {
    const store = createStore();
    try {
      const moderator = await registerAccount(store, 'moderator', 'a strong password');
      const target = await registerAccount(store, 'target', 'a strong password');
      assert.ok(!('error' in moderator));
      assert.ok(!('error' in target));
      await store.tx(async (transaction) => {
        const account = (await transaction.get('accounts', 'moderator'))!;
        await transaction.put('accounts', 'moderator', { ...account, roles: ['moderator'] });
      });

      const snapshot = () =>
        store.tx(async (transaction) => {
          const data: Record<string, unknown> = {};
          for (const collection of ['sanctions', 'auth', 'ipbans', 'modlog', 'players', 'pub']) {
            data[collection] = (await transaction.list(collection)).sort((a, b) =>
              a.id.localeCompare(b.id),
            );
          }
          return data;
        });
      const before = await snapshot();
      const outcome = await runModAction(store, moderator.uid, 'ban', {
        uid: target.uid,
        hours: 24,
        ips: true,
        reason: 'Review this network',
      });
      assert.equal(outcome.ok, false);
      assert.match(outcome.msg, /Only admins can ban addresses/);
      assert.deepEqual(await snapshot(), before);
    } finally {
      await store.close();
    }
  });
}
