"use client";

import { useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import type { MarketPool, MarketToken } from "./model";
import { exportMarketArt, isLongTail, marketTiles, tileColors, tileTone } from "./pixel-art";
import { mapHeight, mapWidth } from "./treemap";
import styles from "./market.module.css";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact" });
const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumSignificantDigits: 6 });
const percent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, signDisplay: "exceptZero" });
const money = (value: number | null) => value === null ? "Unavailable" : dollars.format(value);
const change = (value: number | null) => value === null ? "Unavailable" : percent.format(value) + "%";
const tokenPrice = (value: number | null) => value === null ? "Unavailable" : price.format(value);
const sorts = {
  discovery: "Long-tail first", trending: "Trending rank", volume24hUsd: "Highest volume",
  liquidityUsd: "Highest liquidity", change24h: "Largest gain",
  marketCapUsd: "Largest market cap",
} as const;
type Sort = keyof typeof sorts;
const tones = { up: "Up", down: "Down", flat: "Flat", unknown: "Unavailable" } as const;
const ticker = (pool: MarketPool) => pool.base?.symbol || pool.base?.name || pool.name;

function Token({ token }: { token: MarketToken | null }) {
  if (!token) return <span>Metadata unavailable</span>;
  return <><span>{token.name || token.symbol || "Unnamed token"}{token.name && token.symbol ? ` (${token.symbol})` : ""}</span>
    <code>{token.address}</code>{token.decimals !== null && <small>{token.decimals} decimals</small>}</>;
}

export function PoolMap({ pools }: { pools: MarketPool[] }) {
  const [address, setAddress] = useState<string>();
  const details = useRef<HTMLElement>(null);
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
  const tiles = marketTiles(visible);
  const capped = visible.filter((pool) => pool.base && pool.marketCapUsd !== null);
  const uncapped = visible.filter((pool) => !pool.base || pool.marketCapUsd === null);

  function poolDirectory(entries: MarketPool[]) {
    return (
      <ul className={styles.directory}>
        {entries.map((pool) => (
          <li key={pool.address}>
            <button type="button" aria-pressed={selected?.address === pool.address} aria-controls="selected-pool"
              onClick={() => { setAddress(pool.address); details.current?.focus({ preventScroll: true }); details.current?.scrollIntoView({ block: "nearest" }); }}>
              <strong>{ticker(pool)}</strong>
              <span>{pool.name}{pool.dex && ` · ${pool.dex}`}{isLongTail(pool) && " · Long tail"}</span>
              <span className={styles.directoryMetrics}>{change(pool.change24h)} · {money(pool.marketCapUsd)}</span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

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
        <span>Tile area reflects CoinGecko market cap. Color shows the pool’s 24h price change.</span>
        <ul aria-label="24-hour price change colors">
          {Object.entries(tones).map(([value, label]) => (
            <li key={value}><i aria-hidden="true" style={{ background: tileColors[value as keyof typeof tones] }} />{label}</li>
          ))}
        </ul>
      </div>
      <div className={styles.mapHeader}>
        <p role="status">{visible.length} of {pools.length} pools</p>
        <button type="button" className={styles.export} disabled={!tiles.length}
          onClick={() => setExportError(!exportMarketArt(tiles))}>Export map artwork PNG</button>
      </div>
      {exportError && <p role="alert">PNG export is unavailable in this browser.</p>}
      {selected ? (
        <>
        <div className={styles.explorer}>
          {tiles.length ? <div className={styles.map} role="group" aria-label="Market cap treemap">
            {tiles.map(({ id, x, y, width, height, value: pool }) => {
              const tone = tileTone(pool.change24h);
              return <button key={id} type="button" aria-pressed={selected.base?.address === id}
                aria-controls="selected-pool" aria-label={`${ticker(pool)}, market cap ${money(pool.marketCapUsd)}, 24-hour change ${change(pool.change24h)}`}
                title={`${ticker(pool)} · ${tokenPrice(pool.priceUsd)} · ${change(pool.change24h)} · cap ${money(pool.marketCapUsd)}`}
                onClick={() => { setAddress(pool.address); details.current?.scrollIntoView({ block: "nearest" }); }} className={styles.tile} data-direction={tone}
                style={{ left: `${x / mapWidth * 100}%`, top: `${y / mapHeight * 100}%`,
                  width: `${width / mapWidth * 100}%`, height: `${height / mapHeight * 100}%`,
                  "--tile-tone": tileColors[tone] } as CSSProperties}>
                <span className={styles.tileLabel} aria-hidden="true">
                  <strong>{ticker(pool)}</strong>
                  <span className={styles.tileChange}>{change(pool.change24h)}</span>
                  <span className={styles.tileMetrics}>{tokenPrice(pool.priceUsd)}<br />Cap {money(pool.marketCapUsd)}</span>
                </span>
              </button>;
            })}
          </div> : <p className={styles.notice}>No weighted tiles in this view. Explore the matching pools below.</p>}
          <section ref={details} id="selected-pool" tabIndex={-1} className={styles.details} aria-live="polite" aria-label="Selected pool">
            <p className="eyebrow">{selected.dex ?? "POOL DETAILS"}</p>
            <h2>{selected.name}</h2>
            <dl>
              <dt>Base token price (USD)</dt><dd>{tokenPrice(selected.priceUsd)}</dd>
              <dt>Base token market cap</dt><dd>{money(selected.marketCapUsd)}</dd>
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
        {capped.length > 0 && <section className={styles.discovery} aria-label="Weighted pool directory">
          <h2>Pool directory</h2>
          <p>Browse every matching pool with market-cap data, including pools whose tokens have small tiles.</p>
          {poolDirectory(capped)}
        </section>}
        {uncapped.length > 0 && <section className={styles.discovery} aria-label="Unweighted discovery">
          <h2>Discovery · Market cap unavailable</h2>
          <p>These pools have no usable cap or base-token identity for the weighted map.</p>
          {poolDirectory(uncapped)}
        </section>}
        </>
      ) : <p className={styles.notice}>No pools match the current search and filters.</p>}
    </>
  );
}
