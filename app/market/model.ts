export type MarketToken = {
  address: string;
  name: string;
  symbol: string;
  decimals: number | null;
  logoUrl?: string;
};

export function coinLogo(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && ["coin-images.coingecko.com", "assets.coingecko.com"].includes(url.host) &&
      url.pathname.startsWith("/coins/images/") && !url.username && !url.password) return url.href;
  } catch { /* Invalid upstream logo. */ }
}

export type MarketPool = {
  address: string;
  name: string;
  rank: number;
  dex: string | null;
  base: MarketToken | null;
  quote: MarketToken | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  change24h: number | null;
};

export type MarketWorld = {
  network: "solana";
  fetchedAt: string;
  pools: MarketPool[];
};

type RecordValue = Record<string, unknown>;
export const record = (value: unknown): RecordValue =>
  value && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : {};
export const label = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 100) : "";
export const address = (value: unknown) => typeof value === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value) ? value : "";
export function number(value: unknown, signed = false) {
  const parsed = typeof value === "number" || (typeof value === "string" && value.trim()) ? Number(value) : NaN;
  return Number.isFinite(parsed) && (signed || parsed >= 0) ? parsed : null;
}

export function marketWorld(payload: unknown, now: number): MarketWorld {
  const body = record(payload);
  if (!Array.isArray(body.data)) throw new Error("Invalid pool data");
  const included = new Map<string, RecordValue>();
  for (const item of Array.isArray(body.included) ? body.included : []) {
    const resource = record(item);
    if (typeof resource.id === "string") included.set(resource.id, resource);
  }
  const pools: MarketPool[] = [];
  const seen = new Set<string>();
  for (const item of body.data.slice(0, 20)) {
    const resource = record(item);
    const attrs = record(resource.attributes);
    const poolAddress = address(attrs.address);
    const name = label(attrs.name);
    if (resource.type !== "pool" || !poolAddress || !name || seen.has(poolAddress)) continue;
    seen.add(poolAddress);
    const related = (key: string) => included.get(label(record(record(record(resource.relationships)[key]).data).id));
    const token = (key: string): MarketToken | null => {
      const item = related(key);
      const attrs = record(item?.attributes);
      const tokenAddress = address(attrs.address);
      if (item?.type !== "token" || !tokenAddress) return null;
      const decimals = number(attrs.decimals);
      const logoUrl = coinLogo(attrs.image_url);
      return {
        address: tokenAddress, name: label(attrs.name), symbol: label(attrs.symbol),
        decimals: decimals !== null && Number.isInteger(decimals) && decimals <= 255 ? decimals : null,
        ...(logoUrl && { logoUrl }),
      };
    };
    const dex = related("dex");
    const capValue = attrs.market_cap_usd;
    const marketCap = typeof capValue === "string" && !/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(capValue.trim())
      ? null : number(capValue);
    pools.push({
      address: poolAddress, name, rank: pools.length + 1,
      dex: dex?.type === "dex" ? label(record(dex.attributes).name) || null : null,
      base: token("base_token"), quote: token("quote_token"),
      priceUsd: number(attrs.base_token_price_usd),
      marketCapUsd: marketCap && marketCap > 0 ? marketCap : null,
      liquidityUsd: number(attrs.reserve_in_usd),
      volume24hUsd: number(record(attrs.volume_usd).h24),
      change24h: number(record(attrs.price_change_percentage).h24, true),
    });
  }
  if (body.data.length && !pools.length) throw new Error("No valid pools in the response");
  return { network: "solana", fetchedAt: new Date(now).toISOString(), pools };
}
