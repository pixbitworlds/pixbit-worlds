import "server-only";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { createMarketFeed } from "./feed";
import { PoolMap } from "./pool-map";
import styles from "./market.module.css";

export const metadata: Metadata = { title: "Market World | PIXBIT WORLDS" };
const loadMarket = createMarketFeed(process.env.COINGECKO_PRO_API_KEY);

export default async function MarketPage() {
  await connection();
  const feed = await loadMarket();
  return (
    <main id="main" className={`shell ${styles.world}`}>
      <p className="eyebrow">SOLANA · 24H TRENDING POOLS</p>
      <h1>Market World</h1>
      <p>Explore Solana liquidity pools, one pixel tile at a time.</p>
      <Link className={`button primary ${styles.featuredWorld}`} href="/market/world/So11111111111111111111111111111111111111112" prefetch={false}>
        Open Wrapped SOL World
      </Link>
      {"world" in feed ? (
        <>
          <p className={styles.timestamp}>
            {feed.status === "stale" ? "Cached snapshot · " : "Fetched · "}
            <time dateTime={feed.world.fetchedAt}>{feed.world.fetchedAt.slice(0, 16).replace("T", " ")} UTC</time>
          </p>
          {feed.world.pools.length ? <PoolMap pools={feed.world.pools} /> : <p>No trending pools in this snapshot.</p>}
        </>
      ) : <p className={styles.notice}>Market data is temporarily unavailable. Try again later.</p>}
      <p className={styles.attribution}>Market data by <a href="https://www.coingecko.com/en/api">CoinGecko</a>.</p>
    </main>
  );
}
