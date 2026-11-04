/** Runs async jobs one at a time. Single-process stores use it for isolation; Postgres uses row locks instead. */
export class Queue {
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(handler: () => Promise<T>): Promise<T> {
    const p = this.tail.then(handler, handler);
    this.tail = p.catch(() => undefined);
    return p;
  }
}
