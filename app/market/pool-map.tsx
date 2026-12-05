"use client";

import { useState } from "react";
import type { MarketPool, MarketToken } from "./model";
import styles from "./market.module.css";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact" });
const percent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, signDisplay: "exceptZero" });
const money = (value: number | null) => value === null ? "Unavailable" : dollars.format(value);

function Token({ token }: { token: MarketToken | null }) {
  if (!token) return <span>Metadata unavailable</span>;
  return <><span>{token.name || token.symbol || "Unnamed token"}{token.name && token.symbol ? ` (${token.symbol})` : ""}</span><code>{token.address}</code></>;
}

export function PoolMap({ pools }: { pools: MarketPool[] }) {
  const [address, setAddress] = useState(pools[0].address);
  const selected = pools.find((pool) => pool.address === address) ?? pools[0];
  return (
    <div className={styles.explorer}>
      <div className={styles.map} role="group" aria-label="Trending pools">
        {pools.map((pool) => (
          <button key={pool.address} type="button" aria-pressed={selected.address === pool.address}
            onClick={() => setAddress(pool.address)} className={styles.tile}>
            <span className={styles.rank}>{String(pool.rank).padStart(2, "0")}</span>
            <strong>{pool.name}</strong>
            <span>{money(pool.volume24hUsd)}{pool.volume24hUsd !== null && " vol."}</span>
          </button>
        ))}
      </div>
      <section className={styles.details} aria-live="polite" aria-label="Selected pool">
        <p className="eyebrow">{selected.dex ?? "POOL DETAILS"}</p>
        <h2>{selected.name}</h2>
        <dl>
          <dt>Liquidity</dt><dd>{money(selected.liquidityUsd)}</dd>
          <dt>24h volume</dt><dd>{money(selected.volume24hUsd)}</dd>
          <dt>24h price change</dt><dd>{selected.change24h === null ? "Unavailable" : percent.format(selected.change24h) + "%"}</dd>
          <dt>Base token</dt><dd><Token token={selected.base} /></dd>
          <dt>Quote token</dt><dd><Token token={selected.quote} /></dd>
        </dl>
      </section>
    </div>
  );
}
