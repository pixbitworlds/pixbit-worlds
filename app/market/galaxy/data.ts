import { coinLogo, label, number, record, type MarketWorld } from "../model";
import { isLongTail } from "../pixel-art";

export const globalMarketsUrl = "https://pro-api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=200&page=1&sparkline=false";
export const wrappedSol = "So11111111111111111111111111111111111111112";

export type GalaxyCoin = {
  id: string;
  name: string;
  symbol: string;
  cap: number | null;
  price: number | null;
  change: number | null;
  volume?: number | null;
  logo?: string;
  updatedAt?: string;
  worldMint?: string;
};

export type GalaxySnapshot = { coins: GalaxyCoin[]; fetchedAt: string };

export function globalGalaxy(payload: unknown, time: number): GalaxySnapshot {
  if (!Array.isArray(payload)) throw new Error("Invalid global market data");
  const coins = new Map<string, GalaxyCoin>();
  for (const item of payload.slice(0, 200)) {
    const data = record(item);
    const id = label(data.id);
    const symbol = label(data.symbol);
    const name = label(data.name);
    if (!id || !name || !symbol || coins.has(id)) continue;
    const cap = typeof data.market_cap === "number" ? number(data.market_cap) : null;
    const updated = typeof data.last_updated === "string" ? Date.parse(data.last_updated) : NaN;
    coins.set(id, {
      id, name, symbol: symbol.toUpperCase(), cap: cap || null,
      price: typeof data.current_price === "number" ? number(data.current_price) : null,
      change: typeof data.price_change_percentage_24h === "number" ? number(data.price_change_percentage_24h, true) : null,
      volume: typeof data.total_volume === "number" ? number(data.total_volume) : null,
      logo: coinLogo(data.image), worldMint: id === "solana" ? wrappedSol : undefined,
      updatedAt: Number.isFinite(updated) ? new Date(updated).toISOString() : undefined,
    });
  }
  if (payload.length && !coins.size) throw new Error("No valid global market records");
  return { coins: [...coins.values()], fetchedAt: new Date(time).toISOString() };
}

export function solanaGalaxy(world: MarketWorld): GalaxySnapshot {
  const coins = new Map<string, GalaxyCoin>();
  for (const pool of world.pools.filter(isLongTail)) {
    const token = pool.base;
    if (!token) continue;
    if (coins.has(token.address) && (coins.get(token.address)?.cap || !pool.marketCapUsd)) continue;
    coins.set(token.address, {
      id: token.address, name: token.name || token.symbol || pool.name, symbol: token.symbol || "—",
      cap: pool.marketCapUsd, price: pool.priceUsd, change: pool.change24h,
      logo: token.logoUrl, worldMint: token.address,
    });
  }
  return { coins: [...coins.values()], fetchedAt: world.fetchedAt };
}
