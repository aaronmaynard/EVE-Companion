import type { Clock } from "../ports/repositories";

export const localPageCacheTtlMs = 10 * 60 * 1_000;

interface CacheEntry<Value> {
  readonly value: Value;
  readonly cachedAt: number;
}

export function createLocalPageCache<Value>(clock: Clock) {
  const entries = new Map<string, CacheEntry<Value>>();

  return {
    get(key: string): Value | undefined {
      const entry = entries.get(key);
      if (!entry) return undefined;

      const now = clock.now().getTime();
      const age = now - entry.cachedAt;
      if (!Number.isFinite(now) || age < 0 || age >= localPageCacheTtlMs) {
        entries.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key: string, value: Value): void {
      const cachedAt = clock.now().getTime();
      if (!Number.isFinite(cachedAt)) {
        entries.delete(key);
        return;
      }
      entries.set(key, { value, cachedAt });
    },
  };
}
