import { number, record } from "./model";

export const globalSummaryUrl = "https://pro-api.coingecko.com/api/v3/global";

export function globalSummary(payload: unknown, time: number) {
  const data = record(record(payload).data);
  const cap = record(data.total_market_cap).usd;
  const volume = record(data.total_volume).usd;
  const coins = data.active_cryptocurrencies;
  const marketCap = typeof cap === "number" ? number(cap) : null;
  const volume24h = typeof volume === "number" ? number(volume) : null;
  const coinCount = typeof coins === "number" && Number.isSafeInteger(coins) ? number(coins) : null;
  if (marketCap === null && volume24h === null && coinCount === null) throw new Error("No valid global market totals");
  const source = new Date(typeof data.updated_at === "number" && data.updated_at > 0 ? data.updated_at * 1000 : NaN);
  return { marketCap, volume24h, coinCount, fetchedAt: new Date(time).toISOString(),
    updatedAt: Number.isFinite(source.getTime()) ? source.toISOString() : null };
}
