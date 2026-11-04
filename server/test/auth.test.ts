import { getSessionPlayerId } from '../src/auth.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteStore } from '../src/store/sqlite.ts';
import { login, registerAccount } from '../src/auth.ts';
import { getMe, runAction } from '../src/game/index.ts';

test('accounts: SQLite retains credentials and game progress across server restarts', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'black-ledger-auth-'));
  const file = join(directory, 'test.sqlite');
  let store = new SqliteStore(file);
  try {
    const account = await registerAccount(store, 'persistent', 'a strong password', 'Persistent');
    assert.ok(!('error' in account));
    const result = await runAction(store, account.uid, 'hustle', { d: 'docks' }, 'persist');
    assert.ok(!('error' in result));
    await store.close();
    store = new SqliteStore(file);
    const restored = await login(store, 'PERSISTENT', 'a strong password');
    assert.ok(!('error' in restored));
    assert.equal(restored.uid, account.uid);
    assert.equal(await getSessionPlayerId(store, restored.token), account.uid);
    assert.equal((await getMe(store, restored.uid))!.cash, result.state.cash);
    const second = await registerAccount(store, 'another', 'a strong password', 'Another');
    assert.ok(!('error' in second));
    const accounts = await store.tx((tx) => tx.list('accounts'));
    assert.equal(accounts.length, 2);
    assert.notEqual(accounts[0].doc.salt, accounts[1].doc.salt);
    assert.notEqual(accounts[0].doc.hash, accounts[1].doc.hash);
    assert.ok(accounts.every((row) => !JSON.stringify(row).includes('a strong password')));
    const duplicates = await Promise.all([
      registerAccount(store, 'racing', 'a strong password', 'Racing One'),
      registerAccount(store, 'RACING', 'a strong password', 'Racing Two'),
    ]);
    assert.equal(duplicates.filter((result) => !('error' in result)).length, 1);
  } finally {
    await store.close();
    await rm(directory, { recursive: true, force: true });
  }
});
