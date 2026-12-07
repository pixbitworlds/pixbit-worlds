import "server-only";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { createMarketFeed } from "./feed";
import { Galaxy } from "./galaxy/galaxy";
import { SnapshotBadge } from "./galaxy/snapshot-badge";
import { solanaGalaxy, wrappedSol } from "./galaxy/data";
import { PoolMap } from "./pool-map";
import { LivePixelMarket } from "./live-pixel-market";
import { loadGalaxy, loadPixelSnapshot } from "./pixel-snapshot";
import styles from "./market.module.css";

export const metadata: Metadata = { title: "Market World | PIXBIT WORLDS" };
const key = process.env.COINGECKO_PRO_API_KEY;
const loadMarket = createMarketFeed(key);

export default async function MarketPage({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  await connection();
  const { scope } = await searchParams;
  const mode = scope === "solana" || scope === "treemap" || scope === "galaxy" ? scope : "pixel";
  const isGlobal = mode === "pixel" || mode === "galaxy";
  const [market, galaxy, pixel] = await Promise.all([
    !isGlobal ? loadMarket() : null,
    mode === "galaxy" ? loadGalaxy() : null,
    mode === "pixel" ? loadPixelSnapshot() : null,
  ]);
  const feed = galaxy ?? market;
  const snapshot = galaxy && "world" in galaxy ? galaxy.world
    : market && "world" in market ? solanaGalaxy(market.world) : null;
  const fetched = feed && "world" in feed ? feed.world.fetchedAt : null;
  return (
    <main id="main" className={`shell ${styles.world} ${mode !== "treemap" ? styles.galaxyWorld : ""} ${mode === "pixel" ? styles.pixelWorld : ""}`}>
      <h1>{mode === "pixel" ? "Pixel Market" : mode === "treemap" ? "Market World" : "PIXBIT Galaxy"}</h1>
      <nav aria-label="Market views" className={styles.marketViews}>
        <Link href="/market" aria-current={mode === "pixel" ? "page" : undefined} prefetch={false}>Pixel Market</Link>
        <Link href="/market?scope=galaxy" aria-current={mode === "galaxy" ? "page" : undefined} prefetch={false}>Global Galaxy</Link>
        <Link href="/market?scope=solana" aria-current={mode === "solana" ? "page" : undefined} prefetch={false}>Solana Long Tail</Link>
        <Link href="/market?scope=treemap" aria-current={mode === "treemap" ? "page" : undefined} prefetch={false}>Solana Treemap</Link>
        <Link href={`/market/world/${wrappedSol}`} prefetch={false}>Open Wrapped SOL World</Link>
      </nav>
      {feed && "world" in feed && <SnapshotBadge status={feed.status} fetchedAt={feed.world.fetchedAt} />}
      {pixel ? <LivePixelMarket initial={pixel} />
        : !fetched ? <p className={styles.notice}>Market data is temporarily unavailable. Try again later.</p>
        : mode === "treemap" && market && "world" in market
          ? market.world.pools.length ? <PoolMap pools={market.world.pools} /> : <p>No trending pools in this snapshot.</p>
          : snapshot?.coins.length ? <Galaxy key={mode} coins={snapshot.coins} global={isGlobal} />
            : <p>No coins in this snapshot.</p>}
      <p className={styles.attribution}>
        {isGlobal ? <>Powered by <a href="https://www.coingecko.com/en/api/">CoinGecko API</a></>
          : <>On-chain data provided by <a href="https://www.geckoterminal.com">GeckoTerminal</a></>}.
      </p>
    </main>
  );
}
