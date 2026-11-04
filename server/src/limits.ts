/** Token bucket per key. In memory today; the same interface can sit on Redis when you run several servers. */
export interface RateLimiter {
  take(key: string, cost?: number): boolean;
}

export class MemoryLimiter implements RateLimiter {
  private b = new Map<
    string,
    {
      t: number;
      at: number;
    }
  >();
  private burst: number;
  private perSec: number;

  constructor(burst: number, perSec: number) {
    this.burst = burst;
    this.perSec = perSec;
  }

  take(key: string, cost = 1): boolean {
    const now = Date.now();
    const cur = this.b.get(key) || { t: this.burst, at: now };
    const t = Math.min(this.burst, cur.t + ((now - cur.at) / 1000) * this.perSec);
    if (t < cost) {
      this.b.set(key, { t, at: now });
      return false;
    }
    this.b.set(key, { t: t - cost, at: now });
    if (this.b.size > 5000) for (const [k, v] of this.b) if (now - v.at > 60000) this.b.delete(k);
    return true;
  }
}
