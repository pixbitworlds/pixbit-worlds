import { marketWorld, type MarketWorld } from "./model";

export const trendingUrl = "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&duration=24h";
const freshFor = 60_000;
const staleFor = 15 * 60_000;
const failureCooldown = 30_000;
const maxRetryDelay = 60 * 60_000;

export type MarketFeed =
  | { status: "fresh" | "stale"; world: MarketWorld }
  | { status: "unconfigured" | "unavailable" };

function retryDelay(header: string | null, now: number) {
  const delay = header && /^\d+$/.test(header)
    ? Number(header) * 1000
    : Date.parse(header ?? "") - now;
  return Number.isNaN(delay) ? failureCooldown : Math.max(failureCooldown, Math.min(maxRetryDelay, delay));
}

export function createMarketFeed(key: string | undefined, fetcher = fetch, now = Date.now) {
  let world: MarketWorld | undefined;
  let freshUntil = 0;
  let staleUntil = 0;
  let retryAt = 0;
  let pending: Promise<MarketFeed> | undefined;

  function fallback(): MarketFeed {
    return world && now() < staleUntil ? { status: "stale", world } : { status: "unavailable" };
  }

  async function refresh(): Promise<MarketFeed> {
    try {
      const response = await fetcher(trendingUrl, {
        headers: { Accept: "application/json", "x-cg-pro-api-key": key! },
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        retryAt = now() + (response.status === 429 ? retryDelay(response.headers.get("retry-after"), now()) : failureCooldown);
        return fallback();
      }
      world = marketWorld(await response.json(), now());
      freshUntil = now() + freshFor;
      staleUntil = now() + staleFor;
      return { status: "fresh", world };
    } catch {
      retryAt = now() + failureCooldown;
      return fallback();
    }
  }

  return async (): Promise<MarketFeed> => {
    if (!key?.trim()) return { status: "unconfigured" };
    if (world && now() < freshUntil) return { status: "fresh", world };
    if (now() < retryAt) return fallback();
    pending ??= refresh().finally(() => { pending = undefined; });
    return pending;
  };
}
