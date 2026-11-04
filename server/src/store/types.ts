// The game rules depend on this contract. SQLite and memory implement it today.
// Everything is a JSON document in a named collection. Rules never see SQL.
export type Doc = Record<string, any>;

export interface ListOpts {
  /** Shallow equality on top-level fields, e.g. { sid: 'p_123' }. */
  where?: Record<string, string | number | boolean>;
  orderBy?: string;
  desc?: boolean;
  limit?: number;
}

export interface Row<T = Doc> {
  id: string;
  doc: T;
}

export interface Tx {
  /** lock: true declares intent to update. A concurrent SQL adapter must lock appropriately. */
  get<T = Doc>(
    coll: string,
    id: string,
    options?: {
      lock?: boolean;
    },
  ): Promise<T | undefined>;
  put(coll: string, id: string, doc: Doc): Promise<void>;
  del(coll: string, id: string): Promise<void>;
  list<T = Doc>(coll: string, options?: ListOpts): Promise<Row<T>[]>;
  newId(): string;
}

export interface Store {
  /** Runs fn atomically. If fn throws, nothing it wrote is kept. */
  tx<T>(handler: (transaction: Tx) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
