import "server-only";
import { createCachedFeed } from "./feed";
import { globalGalaxy, globalMarketsUrl } from "./galaxy/data";
import { globalSummary, globalSummaryUrl } from "./global-summary";

function createLoaders() {
  const key = process.env.COINGECKO_PRO_API_KEY;
  return {
    coins: createCachedFeed(key, globalMarketsUrl, globalGalaxy),
    global: createCachedFeed(key, globalSummaryUrl, globalSummary),
  };
}

// Next can bundle pages and route handlers separately. Share caches per Node process.
const runtime = globalThis as typeof globalThis & { pixbitMarketLoaders?: ReturnType<typeof createLoaders> };
const loaders = runtime.pixbitMarketLoaders ??= createLoaders();
export const loadGalaxy = loaders.coins;

export async function loadPixelSnapshot() {
  const [coins, global] = await Promise.all([loaders.coins(), loaders.global()]);
  return { coins, global };
}

export type PixelSnapshot = Awaited<ReturnType<typeof loadPixelSnapshot>>;
