import "server-only";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { createCachedFeed, createMarketFeed } from "./feed";
import { Galaxy } from "./galaxy/galaxy";
import { SnapshotBadge } from "./galaxy/snapshot-badge";
import { globalGalaxy, globalMarketsUrl, solanaGalaxy, wrappedSol } from "./galaxy/data";
import { PoolMap } from "./pool-map";
import styles from "./market.module.css";

export const metadata: Metadata = { title: "Market World | PIXBIT WORLDS" };
const key = process.env.COINGECKO_PRO_API_KEY;
const loadMarket = createMarketFeed(key);
const loadGalaxy = createCachedFeed(key, globalMarketsUrl, globalGalaxy);

export default async function MarketPage({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  await connection();
  const { scope } = await searchParams;
  const mode = scope === "solana" || scope === "treemap" ? scope : "global";
  const market = mode !== "global" ? await loadMarket() : null;
  const galaxy = mode === "global" ? await loadGalaxy() : null;
  const feed = galaxy ?? market;
  const snapshot = galaxy && "world" in galaxy ? galaxy.world
    : market && "world" in market ? solanaGalaxy(market.world) : null;
  const fetched = feed && "world" in feed ? feed.world.fetchedAt : null;
  return (
    <main id="main" className={`shell ${styles.world} ${mode !== "treemap" ? styles.galaxyWorld : ""}`}>
      <h1>{mode === "treemap" ? "Market World" : "PIXBIT Galaxy"}</h1>
      <nav aria-label="Market views" className={styles.marketViews}>
        <Link href="/market" aria-current={mode === "global" ? "page" : undefined} prefetch={false}>Global Galaxy</Link>
        <Link href="/market?scope=solana" aria-current={mode === "solana" ? "page" : undefined} prefetch={false}>Solana Long Tail</Link>
        <Link href="/market?scope=treemap" aria-current={mode === "treemap" ? "page" : undefined} prefetch={false}>Solana Treemap</Link>
        <Link href={`/market/world/${wrappedSol}`} prefetch={false}>Open Wrapped SOL World</Link>
      </nav>
      {feed && "world" in feed && <SnapshotBadge status={feed.status} fetchedAt={feed.world.fetchedAt} />}
      {!fetched ? <p className={styles.notice}>Market data is temporarily unavailable. Try again later.</p>
        : mode === "treemap" && market && "world" in market
          ? market.world.pools.length ? <PoolMap pools={market.world.pools} /> : <p>No trending pools in this snapshot.</p>
          : snapshot?.coins.length ? <Galaxy key={mode} coins={snapshot.coins} global={mode === "global"} />
            : <p>No coins in this snapshot.</p>}
      <p className={styles.attribution}>Market data by <a href="https://www.coingecko.com/en/api">CoinGecko</a>.</p>
    </main>
  );
}
