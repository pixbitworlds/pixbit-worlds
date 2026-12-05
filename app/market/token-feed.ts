import "server-only";

import { address, label, number, record } from "./model";

type TokenSnapshot = {
  name: string;
  symbol: string;
  price: number | null;
  liquidity: number | null;
  volume: number | null;
  fetchedAt: string;
};

const cache = new Map<string, { snapshot: TokenSnapshot | undefined; time: number }>();
const pending = new Map<string, Promise<TokenSnapshot | undefined>>();
let retryAt = 0;
let windowUntil = 0;
let requests = 0;

export function readWorldToken(mint: string): Promise<TokenSnapshot | undefined> {
  const key = process.env.COINGECKO_PRO_API_KEY?.trim();
  const now = Date.now();
  const saved = cache.get(mint);
  const stale = saved && now - saved.time < 15 * 60_000 ? saved.snapshot : undefined;
  if (saved && now - saved.time < 60_000) return Promise.resolve(saved.snapshot);
  const active = pending.get(mint);
  if (active) return active;
  if (!key || !address(mint) || now < retryAt || pending.size >= 4) return Promise.resolve(stale);
  if (now >= windowUntil) {
    windowUntil = now + 60_000;
    requests = 0;
  }
  if (requests >= 24) return Promise.resolve(stale);
  requests++;
  const request = (async () => {
    try {
      const response = await fetch(`https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/${mint}`, {
        headers: { Accept: "application/json", "x-cg-pro-api-key": key },
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        if (response.status === 404) {
          // Bound repeat requests for mints missing from the provider.
          remember(mint, undefined);
        } else {
          const header = response.headers.get("Retry-After");
          const delay = header && /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header ?? "") - Date.now();
          retryAt = Math.max(retryAt, Date.now() + Math.min(3_600_000, Math.max(30_000, delay || 0)));
        }
        return stale;
      }
      const resource = record(record(await response.json()).data);
      const attrs = record(resource.attributes);
      if (resource.type !== "token" || attrs.address !== mint) throw new Error("Unexpected token response");
      const snapshot = {
        name: label(attrs.name), symbol: label(attrs.symbol), price: number(attrs.price_usd),
        liquidity: number(attrs.total_reserve_in_usd), volume: number(record(attrs.volume_usd).h24),
        fetchedAt: new Date().toISOString(),
      };
      remember(mint, snapshot);
      return snapshot;
    } catch {
      retryAt = Math.max(retryAt, Date.now() + 30_000);
      return stale;
    }
  })().finally(() => pending.delete(mint));
  pending.set(mint, request);
  return request;
}

function remember(mint: string, snapshot: TokenSnapshot | undefined) {
  cache.delete(mint);
  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  cache.set(mint, { snapshot, time: Date.now() });
}
