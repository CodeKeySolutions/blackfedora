import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Doc, ListOpts, Row, Store, Tx } from './types.ts';
import { Queue } from './queue.ts';
import { createReadableViews } from './sqlite-views.ts';

const FIELD = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Default persistent store: one SQLite file, zero dependencies (Node's built-in node:sqlite).
 * SQLite has a single writer, so transactions run one at a time. That is plenty for a first community;
 * see docs/SCALING.md for the Postgres adapter that removes this limit.
 */
export class SqliteStore implements Store {
  private db: DatabaseSync;
  private q = new Queue();

  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
      CREATE TABLE IF NOT EXISTS docs (coll TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (coll, id)) WITHOUT ROWID;`);
    createReadableViews(this.db);
  }

  tx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.q.run(async () => {
      const db = this.db;
      const getS = db.prepare('SELECT data FROM docs WHERE coll=? AND id=?');
      const putS = db.prepare('INSERT INTO docs (coll,id,data) VALUES (?,?,?) ON CONFLICT(coll,id) DO UPDATE SET data=excluded.data');
      const delS = db.prepare('DELETE FROM docs WHERE coll=? AND id=?');
      const tx: Tx = {
        async get(coll, id) {
          const r = getS.get(coll, id) as { data: string } | undefined;
          return r ? JSON.parse(r.data) : undefined;
        },
        async put(coll, id, doc) { putS.run(coll, id, JSON.stringify(doc)); },
        async del(coll, id) { delS.run(coll, id); },
        async list(coll, opts?: ListOpts) {
          const args: (string | number)[] = [coll];
          let sql = 'SELECT id,data FROM docs WHERE coll=?';
          for (const [k, v] of Object.entries(opts?.where || {})) {
            if (!FIELD.test(k)) throw new Error('bad field ' + k);
            sql += ` AND json_extract(data,'$.${k}')=?`;
            args.push(typeof v === 'boolean' ? (v ? 1 : 0) : v);
          }
          if (opts?.orderBy) {
            if (!FIELD.test(opts.orderBy)) throw new Error('bad field ' + opts.orderBy);
            sql += ` ORDER BY json_extract(data,'$.${opts.orderBy}') ${opts.desc ? 'DESC' : 'ASC'}`;
          }
          if (opts?.limit) { sql += ' LIMIT ?'; args.push(opts.limit); }
          const rows = db.prepare(sql).all(...args) as { id: string; data: string }[];
          return rows.map(r => ({ id: r.id, doc: JSON.parse(r.data) })) as Row<any>[];
        },
        newId: () => randomBytes(8).toString('hex'),
      };
      db.exec('BEGIN IMMEDIATE');
      try {
        const out = await fn(tx);
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    });
  }
  async close() { this.db.close(); }
}
