import Link from "next/link";
import type { GalaxyCoin } from "./data";
import { changeFormat, direction, priceFormat } from "./draw";
import { tileColors, tileTone } from "../pixel-art";
import { mapHeight, mapWidth, squarify } from "../treemap";
import market from "../market.module.css";
import styles from "./galaxy.module.css";

const capFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact" });
const cap = (value: number | null) => value === null ? "Unavailable" : capFormat.format(value);
const change = (value: number | null) => value === null ? "Unavailable" : changeFormat.format(value) + "%";

type PanelProps = {
  coins: GalaxyCoin[];
  selected: GalaxyCoin | undefined;
  pick: (coin: GalaxyCoin) => void;
};

export function MarketOverview({ coins, selected, pick }: PanelProps) {
  const ranked = coins.filter((coin) => coin.cap !== null).sort((a, b) => b.cap! - a.cap!);
  const total = ranked.reduce((sum, coin) => sum + coin.cap!, 0);
  const up = coins.filter((coin) => direction(coin.change) === "up").length;
  const down = coins.filter((coin) => direction(coin.change) === "down").length;
  const flat = coins.filter((coin) => direction(coin.change) === "flat").length;
  return (
    <aside className={styles.leftRail} aria-label="Market context">
      <section className={styles.panel} aria-label="Market Overview">
        <h2>Market Overview</h2>
        <dl className={styles.overview}>
          <dt>Shown market cap</dt><dd>{cap(ranked.length && Number.isFinite(total) ? total : null)}</dd>
          <dt>Coins with a cap</dt><dd>{ranked.length} / {coins.length}</dd>
          <dt>Up / down / flat</dt><dd>{up} / {down} / {flat}</dd>
        </dl>
        <p className={styles.updated}>Current Galaxy selection of coins.</p>
      </section>
      <section className={styles.panel} aria-label="Top Cryptos">
        <h2>Top Cryptos</h2>
        {ranked.length ? <ul className={styles.coinList}>
          {ranked.slice(0, 6).map((coin) => (
            <li key={coin.id}><button type="button" aria-pressed={coin.id === selected?.id}
              onClick={() => pick(coin)} title={coin.name}>
              <span className={styles.listIdentity}><CoinLogo coin={coin} /><strong>{coin.symbol}</strong></span>
              <span>{cap(coin.cap)}</span>
            </button></li>
          ))}
        </ul> : <p>Market cap unavailable.</p>}
      </section>
    </aside>
  );
}

function CoinLogo({ coin }: { coin: GalaxyCoin }) {
  return coin.logo ? <span className={styles.coinLogo} aria-hidden="true" style={{ backgroundImage: `url("${coin.logo}")` }} /> : null;
}

export function SelectedToken({ selected }: { selected: GalaxyCoin }) {
  return <aside aria-label="Selected coin" aria-live="polite" className={styles.details}>
    <p className={styles.detailLabel}>Selected Token</p>
    <p className={`${styles.symbol} notranslate`} translate="no"><CoinLogo coin={selected} />{selected.symbol}</p>
    <h2 className="notranslate" translate="no">{selected.name}</h2>
    <dl>
      <dt>Price</dt><dd translate="no" className="notranslate">{selected.price === null ? "Unavailable" : priceFormat.format(selected.price)}</dd>
      <dt>Market cap</dt><dd translate="no" className="notranslate">{cap(selected.cap)}</dd>
      <dt>24h change</dt><dd translate="no" className="notranslate" data-direction={direction(selected.change)}>{change(selected.change)}</dd>
    </dl>
    {selected.updatedAt && <p className={styles.updated}>CoinGecko update <time dateTime={selected.updatedAt}>
      {selected.updatedAt.slice(0, 16).replace("T", " ")} UTC</time></p>}
    {selected.worldMint && <Link className={styles.enter} href={`/market/world/${selected.worldMint}`} prefetch={false}>
      {selected.id === "solana" ? "Open Wrapped SOL World" : "Enter token world"}
    </Link>}
  </aside>;
}

export function MarketDetails({ coins, selected, pick }: PanelProps) {
  const movers = coins.filter((coin) => coin.change !== null && Math.abs(coin.change) >= 10)
    .sort((a, b) => Math.abs(b.change!) - Math.abs(a.change!)).slice(0, 3);
  const tiles = squarify(coins.map((coin) => ({ id: coin.id, weight: coin.cap ?? 0, value: coin })), mapWidth, mapHeight);
  return <div className={styles.rightRail}>
    {selected && <SelectedToken selected={selected} />}
    <section className={styles.panel} aria-label="Market Alerts" data-dashboard-extra>
      <h2>Market Alerts</h2>
      <p className={styles.updated}>Snapshot moves of 10% or more over 24h.</p>
      {movers.length ? <ul className={styles.coinList}>
        {movers.map((coin) => <li key={coin.id}><button type="button" aria-pressed={coin.id === selected?.id}
          onClick={() => pick(coin)}>
          <strong>{coin.symbol}</strong><span data-direction={direction(coin.change)}>{change(coin.change)}</span>
        </button></li>)}
      </ul> : <p>{coins.some((coin) => coin.change !== null) ? "No matching moves in this snapshot." : "24h change unavailable."}</p>}
    </section>
    <section className={`${styles.panel} ${styles.miniTreemap}`} aria-label="Market Cap Treemap" data-dashboard-extra>
      <h2>Market Cap Treemap</h2>
      <p className={styles.updated}>Area by market cap · Shown coins</p>
      {tiles.length ? <div className={market.map} role="group" aria-label="Dashboard market cap tiles">
        {tiles.map(({ id, x, y, width, height, value: coin }) => {
          const tone = tileTone(coin.change);
          return <button key={id} className={market.tile} type="button" data-direction={tone}
            aria-label={`${coin.symbol}, market cap ${cap(coin.cap)}`} aria-pressed={coin.id === selected?.id}
            title={`${coin.name} · ${cap(coin.cap)}`} onClick={() => pick(coin)}
            style={{
              left: `${x / mapWidth * 100}%`, top: `${y / mapHeight * 100}%`,
              width: `${width / mapWidth * 100}%`, height: `${height / mapHeight * 100}%`,
              "--tile-tone": tileColors[tone],
            } as React.CSSProperties}>
            <span className={market.tileLabel} aria-hidden="true"><strong>{coin.symbol}</strong></span>
          </button>;
        })}
      </div> : <p>Market cap unavailable.</p>}
    </section>
  </div>;
}
