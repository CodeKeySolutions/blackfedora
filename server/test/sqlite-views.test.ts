import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SqliteStore } from '../src/store/sqlite.ts';
import { registerAccount } from '../src/auth.ts';
import { runModAction } from '../src/moderation.ts';
import { act } from './helpers.ts';

test('sqlite views: each collection reads as a plain table, and roles can be edited from accounts', async () => {
  const dir = mkdtempSync(joinPath(tmpdir(), 'bl-views-')), file = joinPath(dir, 'game.sqlite');
  const store = new SqliteStore(file);
  try {
    const boss = await registerAccount(store, 'Boss', 'a strong password', 'Boss');
    const joe = await registerAccount(store, 'Joe', 'a strong password', 'Joe');
    assert.ok(!('error' in boss) && !('error' in joe));
    await act(store, joe.uid, 'chat', { text: 'hello city' });

    const db = new DatabaseSync(file);
    const all = (sql: string) => (db.prepare(sql).all() as Record<string, any>[]).map(row => ({ ...row }));
    assert.deepEqual(all(`SELECT username, character, roles FROM accounts ORDER BY username`),
      [{ username: 'boss', character: 'Boss', roles: '' }, { username: 'joe', character: 'Joe', roles: '' }]);
    assert.ok(!('hash' in all('SELECT * FROM accounts')[0]), 'password hashes stay out of the view');

    db.exec(`UPDATE accounts SET roles = 'superadmin, beta' WHERE username = 'boss'`);
    // db.exec("UPDATE players SET level = 1000, cash = 1000000 WHERE name = 'rexis'");
    assert.equal(all(`SELECT roles FROM accounts WHERE username='boss'`)[0].roles, 'superadmin, beta');
    assert.ok((await runModAction(store, boss.uid, 'mute', { uid: joe.uid, hours: 2, reason: 'spam' })).ok, 'role edit took effect');

    const player = all(`SELECT name, username, level, cash FROM players WHERE name='Joe'`)[0];
    assert.deepEqual({ ...player }, { name: 'Joe', username: 'joe', level: 1, cash: 400 });
    assert.equal(all('SELECT message FROM chat')[0].message, 'hello city');
    assert.deepEqual({ ...all('SELECT player, kind, reason, by_staff FROM bans_and_mutes')[0] }, { player: 'Joe', kind: 'mute', reason: 'spam', by_staff: 'Boss' });
    assert.equal(all('SELECT action FROM mod_log')[0].action, 'mute');
    for (const view of ['families', 'family_members', 'market_listings', 'buy_orders', 'bounties', 'turf', 'wire_feed', 'sessions', 'reports', 'word_filter', 'trade_history', 'addresses', 'banned_addresses']) all('SELECT * FROM ' + view);
    db.close();
  } finally {
    await store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
