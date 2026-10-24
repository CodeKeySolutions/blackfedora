import { randomBytes } from 'node:crypto';
import type { Doc, ListOpts, Row, Store, Tx } from './types.ts';
import { Queue } from './queue.ts';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export function matches(doc: Doc, where?: ListOpts['where']): boolean {
  if (!where) return true;
  for (const [k, v] of Object.entries(where)) if (doc[k] !== v) return false;
  return true;
}
export function sortRows<T>(rows: Row<T>[], opts?: ListOpts): Row<T>[] {
  if (opts?.orderBy) {
    const f = opts.orderBy, dir = opts.desc ? -1 : 1;
    rows.sort((a: any, b: any) => (a.doc[f] > b.doc[f] ? 1 : a.doc[f] < b.doc[f] ? -1 : 0) * dir);
  }
  return opts?.limit ? rows.slice(0, opts.limit) : rows;
}

/** In-memory store for tests and quick experiments. Not persistent. */
export class MemoryStore implements Store {
  private data = new Map<string, Map<string, Doc>>();
  private q = new Queue();

  tx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.q.run(async () => {
      const writes = new Map<string, Map<string, Doc | null>>();
      const data = this.data;
      const tx: Tx = {
        async get(coll, id) {
          const w = writes.get(coll)?.get(id);
          if (w !== undefined) return w === null ? undefined : (clone(w) as any);
          const d = data.get(coll)?.get(id);
          return d ? (clone(d) as any) : undefined;
        },
        async put(coll, id, doc) {
          if (!writes.has(coll)) writes.set(coll, new Map());
          writes.get(coll)!.set(id, clone(doc));
        },
        async del(coll, id) {
          if (!writes.has(coll)) writes.set(coll, new Map());
          writes.get(coll)!.set(id, null);
        },
        async list(coll, opts) {
          const merged = new Map<string, Doc>(data.get(coll) || []);
          for (const [id, d] of writes.get(coll) || []) { if (d === null) merged.delete(id); else merged.set(id, d); }
          const rows: Row<any>[] = [];
          for (const [id, d] of merged) if (matches(d, opts?.where)) rows.push({ id, doc: clone(d) });
          return sortRows(rows, opts);
        },
        newId: () => randomBytes(8).toString('hex'),
      };
      const out = await fn(tx);
      for (const [coll, m] of writes) {
        if (!data.has(coll)) data.set(coll, new Map());
        const c = data.get(coll)!;
        for (const [id, d] of m) { if (d === null) c.delete(id); else c.set(id, d); }
      }
      return out;
    });
  }
  async close() {}
}
