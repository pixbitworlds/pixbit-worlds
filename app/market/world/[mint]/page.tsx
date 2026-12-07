import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CollaborativeWorld } from "../../collab/collaborative-world";
import { address } from "../../model";
import { readWorldToken } from "../../token-feed";
import styles from "../../market.module.css";
import { MintAddress } from "../mint-address";
import { WorldEditor } from "../world-editor";

export const metadata = { title: "Token World | PIXBIT WORLDS" };

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumSignificantDigits: 6 });
const money = (value: number | null) => value === null ? "Unavailable" : dollars.format(value);

export default async function TokenWorld({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  if (!address(mint)) notFound();
  await connection();
  const token = await readWorldToken(mint);
  const name = token?.name || token?.symbol || "Solana Token";
  return (
    <main id="main" className={`shell pro-page ${styles.tokenWorld}`}>
      <header className={styles.worldIntro}>
        <Link className={`button ${styles.backToMarket}`} href="/market" prefetch={false}><span aria-hidden="true">←</span> Back to Market</Link>
        <h1>{name} World</h1>
        <MintAddress mint={mint} />
        {token ? (
          <>
            <dl className={styles.worldStats}>
              <div><dt>Symbol</dt><dd>{token.symbol || "Unavailable"}</dd></div>
              <div><dt>Price</dt><dd>{money(token.price)}</dd></div>
              <div><dt>Reported liquidity</dt><dd>{money(token.liquidity)}</dd></div>
              <div><dt>24h volume</dt><dd>{money(token.volume)}</dd></div>
            </dl>
            <p className={styles.timestamp}>Snapshot fetched <time dateTime={token.fetchedAt}>{token.fetchedAt.slice(0, 16).replace("T", " ")} UTC</time></p>
          </>
        ) : <p>CoinGecko data is unavailable for this mint. You can still customize the local canvas.</p>}
        <p>Drafts save on this device. Share this page to open the same token world on another device. Export PNG to share your artwork.</p>
        <p className={styles.attribution}>On-chain data provided by <a href="https://www.geckoterminal.com">GeckoTerminal</a>.</p>
      </header>
      <WorldEditor key={`studio:${mint}`} mint={mint} volume={token?.volume ?? null} liquidity={token?.liquidity ?? null} />
      <CollaborativeWorld key={`collab:${mint}`} mint={mint} />
    </main>
  );
}
