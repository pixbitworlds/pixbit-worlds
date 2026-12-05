"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import type { MarketPool, MarketToken } from "./model";
import { exportMarketArt, isLongTail, tileColors, tileSpan, tileTone } from "./pixel-art";
import styles from "./market.module.css";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact" });
const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumSignificantDigits: 6 });
const percent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, signDisplay: "exceptZero" });
const money = (value: number | null) => value === null ? "Unavailable" : dollars.format(value);
const change = (value: number | null) => value === null ? "Unavailable" : percent.format(value) + "%";
const sorts = {
  discovery: "Long-tail first", trending: "Trending rank", volume24hUsd: "Highest volume",
  liquidityUsd: "Highest liquidity", change24h: "Largest gain",
} as const;
type Sort = keyof typeof sorts;
const tones = { up: "Up", down: "Down", flat: "Flat", unknown: "Unavailable" } as const;

function Token({ token }: { token: MarketToken | null }) {
  if (!token) return <span>Metadata unavailable</span>;
  return <><span>{token.name || token.symbol || "Unnamed token"}{token.name && token.symbol ? ` (${token.symbol})` : ""}</span>
    <code>{token.address}</code>{token.decimals !== null && <small>{token.decimals} decimals</small>}</>;
}

export function PoolMap({ pools }: { pools: MarketPool[] }) {
  const [address, setAddress] = useState<string>();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("discovery");
  const [scope, setScope] = useState("all");
  const [direction, setDirection] = useState("all");
  const [exportError, setExportError] = useState(false);
  const term = query.trim().toLowerCase();
  const visible = pools.filter((pool) =>
    (scope !== "long-tail" || isLongTail(pool)) &&
    (direction === "all" || tileTone(pool.change24h) === direction) &&
    (!term || [pool.name, pool.address, pool.dex, pool.base?.name, pool.base?.symbol, pool.base?.address,
      pool.quote?.name, pool.quote?.symbol, pool.quote?.address].some((value) => value?.toLowerCase().includes(term))))
    .sort((a, b) => {
      if (sort === "discovery") return Number(isLongTail(b)) - Number(isLongTail(a)) || a.rank - b.rank;
      if (sort === "trending") return a.rank - b.rank;
      return (b[sort] ?? -Infinity) - (a[sort] ?? -Infinity) || a.rank - b.rank;
    });
  const selected = visible.find((pool) => pool.address === address) ?? visible[0];

  return (
    <>
      <div className={styles.controls}>
        <label>Search tokens or pools<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, symbol or address" /></label>
        <label>Sort by<select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          {Object.entries(sorts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Pool scope<select value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="all">All trending pools</option><option value="long-tail">Liquidity below $1M</option>
        </select></label>
        <label>24h direction<select value={direction} onChange={(e) => setDirection(e.target.value)}>
          <option value="all">Any direction</option>
          {Object.entries(tones).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
      <p className={styles.hint}>Long-tail discovery prioritizes trending pools with reported liquidity below $1M.</p>
      <div className={styles.legend}>
        <span>Tile width · 24h volume: under $100K / $100K–&lt;$1M / $1M+. Unavailable uses the smallest size.</span>
        <ul aria-label="24-hour price change colors">
          {Object.entries(tones).map(([value, label]) => (
            <li key={value}><i aria-hidden="true" style={{ background: tileColors[value as keyof typeof tones] }} />{label}</li>
          ))}
        </ul>
      </div>
      <div className={styles.mapHeader}>
        <p role="status">{visible.length} of {pools.length} pools</p>
        <button type="button" className={styles.export} disabled={!visible.length}
          onClick={() => setExportError(!exportMarketArt(visible))}>Export map artwork PNG</button>
      </div>
      {exportError && <p role="alert">PNG export is unavailable in this browser.</p>}
      {selected ? (
        <div className={styles.explorer}>
          <div className={styles.map} role="group" aria-label="Trending pools">
            {visible.map((pool) => (
              <button key={pool.address} type="button" aria-pressed={selected.address === pool.address}
                onClick={() => setAddress(pool.address)} className={styles.tile}
                style={{ "--tile-span": tileSpan(pool.volume24hUsd), "--tile-tone": tileColors[tileTone(pool.change24h)] } as CSSProperties}>
                <span className={styles.rank}>#{pool.rank}{isLongTail(pool) && " · LONG TAIL"}</span>
                <strong>{pool.name}</strong>
                <span>{change(pool.change24h)} <small>· {money(pool.volume24hUsd)} vol.</small></span>
              </button>
            ))}
          </div>
          <section className={styles.details} aria-live="polite" aria-label="Selected pool">
            <p className="eyebrow">{selected.dex ?? "POOL DETAILS"}</p>
            <h2>{selected.name}</h2>
            <dl>
              <dt>Base token price (USD)</dt><dd>{selected.priceUsd === null ? "Unavailable" : price.format(selected.priceUsd)}</dd>
              <dt>Liquidity</dt><dd>{money(selected.liquidityUsd)}</dd>
              <dt>24h volume</dt><dd>{money(selected.volume24hUsd)}</dd>
              <dt>24h price change</dt><dd>{change(selected.change24h)}</dd>
              <dt>Pool address</dt><dd><code>{selected.address}</code></dd>
              <dt>Base token</dt><dd><Token token={selected.base} /></dd>
              <dt>Quote token</dt><dd><Token token={selected.quote} /></dd>
            </dl>
            {selected.base && <Link className={styles.worldLink} href={`/market/world/${selected.base.address}`} prefetch={false}>Open base token world</Link>}
            {selected.quote && <Link className={styles.worldLink} href={`/market/world/${selected.quote.address}`} prefetch={false}>Open quote token world</Link>}
          </section>
        </div>
      ) : <p className={styles.notice}>No pools match the current search and filters.</p>}
    </>
  );
}
