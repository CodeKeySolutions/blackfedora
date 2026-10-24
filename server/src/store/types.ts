// The only thing the game rules know about storage. Postgres, SQLite and memory all implement this.
// Everything is a JSON document in a named collection. Rules never see SQL.

export type Doc = Record<string, any>;
export interface ListOpts {
  /** Shallow equality on top-level fields, e.g. { sid: 'p_123' }. */
  where?: Record<string, string | number | boolean>;
  orderBy?: string;
  desc?: boolean;
  limit?: number;
}
export interface Row<T = Doc> { id: string; doc: T }

export interface Tx {
  /** lock: true means "I will write this row": Postgres turns it into SELECT ... FOR UPDATE. */
  get<T = Doc>(coll: string, id: string, opts?: { lock?: boolean }): Promise<T | undefined>;
  put(coll: string, id: string, doc: Doc): Promise<void>;
  del(coll: string, id: string): Promise<void>;
  list<T = Doc>(coll: string, opts?: ListOpts): Promise<Row<T>[]>;
  newId(): string;
}

export interface Store {
  /** Runs fn atomically. If fn throws, nothing it wrote is kept. */
  tx<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
