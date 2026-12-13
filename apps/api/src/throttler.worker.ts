import type { ThrottlerStorage } from "@nestjs/throttler";

interface Counter {
  hits: number[];
  blockedUntil: number;
}

/** Os timers do armazenamento padrão do Nest pertencem à requisição que os inicia. */
export class WorkerThrottlerStorage implements ThrottlerStorage {
  private readonly counters = new Map<string, Counter>();
  private nextSweep = 0;

  async increment(key: string, ttl: number, limit: number, blockDuration: number) {
    const now = Date.now();
    if (now >= this.nextSweep) {
      for (const [name, counter] of this.counters) {
        const lastHit = counter.hits.at(-1) ?? 0;
        if (lastHit <= now && counter.blockedUntil <= now) this.counters.delete(name);
      }
      this.nextSweep = now + 60_000;
    }

    const counter = this.counters.get(key) ?? { hits: [], blockedUntil: 0 };
    this.counters.set(key, counter);
    if (counter.blockedUntil > 0 && counter.blockedUntil <= now) {
      counter.hits = [];
      counter.blockedUntil = 0;
    }
    counter.hits = counter.hits.filter((expiresAt) => expiresAt > now);
    const isBlocked = counter.blockedUntil > now || counter.hits.length >= limit;
    if (!isBlocked) counter.hits.push(now + ttl);
    if (isBlocked && counter.blockedUntil === 0 && blockDuration > 0) {
      counter.blockedUntil = now + blockDuration;
    }

    const nextExpiry = counter.hits[0] ?? now;
    return {
      totalHits: counter.hits.length + Number(isBlocked),
      timeToExpire: Math.ceil((nextExpiry - now) / 1000),
      isBlocked,
      timeToBlockExpire: isBlocked
        ? Math.ceil(((counter.blockedUntil || nextExpiry) - now) / 1000)
        : 0,
    };
  }
}
