import { marketWorld, type MarketWorld } from "./model";

export const trendingUrl = "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&duration=24h";
const freshFor = 60_000;
const staleFor = 15 * 60_000;
const failureCooldown = 30_000;
const maxRetryDelay = 60 * 60_000;

export type SnapshotStatus = "fresh" | "cached" | "stale";

type CachedFeed<T> =
  | { status: SnapshotStatus; world: T }
  | { status: "unconfigured" | "unavailable" };

export type MarketFeed = CachedFeed<MarketWorld>;

function retryDelay(header: string | null, now: number) {
  const delay = header && /^\d+$/.test(header)
    ? Number(header) * 1000
    : Date.parse(header ?? "") - now;
  return Number.isNaN(delay) ? failureCooldown : Math.max(failureCooldown, Math.min(maxRetryDelay, delay));
}

export function createMarketFeed(key: string | undefined, fetcher = fetch, now = Date.now) {
  return createCachedFeed(key, trendingUrl, marketWorld, fetcher, now);
}

export function createCachedFeed<T>(
  key: string | undefined, url: string, parse: (payload: unknown, now: number) => T, fetcher = fetch, now = Date.now,
) {
  let world: T | undefined;
  let freshUntil = 0;
  let staleUntil = 0;
  let retryAt = 0;
  let pending: Promise<CachedFeed<T>> | undefined;

  function fallback(): CachedFeed<T> {
    return world && now() < staleUntil ? { status: "stale", world } : { status: "unavailable" };
  }

  async function refresh(): Promise<CachedFeed<T>> {
    try {
      const response = await fetcher(url, {
        headers: { Accept: "application/json", "x-cg-pro-api-key": key! },
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        retryAt = now() + (response.status === 429 ? retryDelay(response.headers.get("retry-after"), now()) : failureCooldown);
        return fallback();
      }
      world = parse(await response.json(), now());
      freshUntil = now() + freshFor;
      staleUntil = now() + staleFor;
      return { status: "fresh", world };
    } catch {
      retryAt = now() + failureCooldown;
      return fallback();
    }
  }

  return async (): Promise<CachedFeed<T>> => {
    if (!key?.trim()) return { status: "unconfigured" };
    if (world && now() < freshUntil) return { status: "cached", world };
    if (now() < retryAt) return fallback();
    pending ??= refresh().finally(() => { pending = undefined; });
    return pending;
  };
}
