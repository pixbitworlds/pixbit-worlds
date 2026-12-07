"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import type { GalaxyCoin } from "./galaxy/data";
import { SelectedToken } from "./galaxy/dashboard-panels";
import { changeFormat, direction, priceFormat } from "./galaxy/draw";
import { mapHeight, mapWidth, squarify } from "./treemap";
import styles from "./pixel-market.module.css";

const compactUsd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact" });
const formatCount = new Intl.NumberFormat("en-US");
const price = (coin: GalaxyCoin) => coin.price === null ? "Unavailable" : priceFormat.format(coin.price);
const cap = (value: number | null) => value === null ? "Unavailable" : compactUsd.format(value);
const movement = (coin: GalaxyCoin) => coin.change === null ? "Unavailable" : coin.change !== 0 && Math.abs(coin.change) < .01
  ? "<0.01%" : changeFormat.format(coin.change) + "%";
const featuredIds = ["bitcoin", "ethereum", "binancecoin"];

type GlobalTotals = {
  marketCap: number | null;
  volume24h: number | null;
  coinCount: number | null;
  fetchedAt: string;
  updatedAt: string | null;
  status: "fresh" | "cached" | "stale";
};

function summarize(coins: GalaxyCoin[], metric: "cap" | "volume") {
  const values = coins.map((coin) => coin[metric]).filter((amount): amount is number =>
    typeof amount === "number" && Number.isFinite(amount) && amount >= 0);
  const total = values.reduce((sum, value) => sum + value, 0);
  return { value: values.length && Number.isFinite(total) ? compactUsd.format(total) : "Unavailable", covered: values.length };
}

function SourceTime({ value }: { value: string | null | undefined }) {
  return value ? <time dateTime={value} translate="no">{value.slice(0, 16).replace("T", " ")} UTC</time> : <>Source time unavailable</>;
}

export function PixelMarket({ coins, global }: { coins: GalaxyCoin[]; global?: GlobalTotals }) {
  const [count, setCount] = useState(20);
  const [view, setView] = useState<"cards" | "treemap">("cards");
  const [selection, setSelection] = useState<string>();
  const triggerRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const visible = useMemo(() => coins.slice(0, count), [coins, count]);
  const selected = visible.find((coin) => coin.id === selection);
  const featured = featuredIds.flatMap((id) => visible.find((coin) => coin.id === id) ?? []);
  const ranked = visible.filter((coin) => !featuredIds.includes(coin.id));
  const tiles = useMemo(() => squarify(visible.map((coin) => ({ id: coin.id, weight: coin.cap ?? 0, value: coin })), mapWidth, mapHeight), [visible]);
  const marketCap = summarize(visible, "cap");
  const volume = summarize(visible, "volume");
  const volumeTimes = visible.filter((coin) => coin.volume != null && coin.updatedAt).map((coin) => coin.updatedAt!).sort();
  const earliest = volumeTimes[0];
  const latest = volumeTimes.at(-1);

  useEffect(() => {
    let rafId: number | null = null;
    if (selection) {
      rafId = requestAnimationFrame(() => {
        closeButtonRef.current?.focus();
      });
    } else if (triggerRef.current) {
      const node = triggerRef.current;
      triggerRef.current = null;
      if (document.body.contains(node)) {
        node.focus();
      }
    }
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [selection]);

  useEffect(() => {
    if (!selection) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelection(undefined);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selection]);

  function card(coin: GalaxyCoin, compact = false, style?: React.CSSProperties) {
    const tone = direction(coin.change);
    const arrow = tone === "up" ? "▲" : tone === "down" ? "▼" : tone === "flat" ? "—" : "";
    const identity = coin.id === "bitcoin" || coin.id === "ethereum" ? coin.id : undefined;
    return (
      <button key={coin.id} type="button" className={`${styles.card} ${compact ? styles.tile : ""} notranslate`}
        data-tone={tone} data-coin={identity} data-id={coin.id} translate="no" aria-pressed={selected?.id === coin.id}
        aria-label={`${coin.symbol}, ${coin.name}, price ${price(coin)}, market cap ${cap(coin.cap)}, 24h change ${movement(coin)}`}
        onClick={(event) => {
          triggerRef.current = event.currentTarget;
          setSelection((previous) => previous === coin.id ? undefined : coin.id);
        }} style={style}>
        <span className={styles.landscape} aria-hidden="true" />
        <span className={styles.cardInfo} aria-hidden="true">
          {coin.logo && <Image className={styles.logo} src={coin.logo} alt="" width={96} height={96}
            unoptimized loading={!compact && featuredIds.includes(coin.id) ? "eager" : "lazy"} />}
          <span className={styles.quote}>
            <strong className={styles.ticker}>{coin.symbol}</strong>
            <span className={styles.price}>{price(coin)}</span>
            <span className={styles.change}>{movement(coin)} <span className={styles.arrow}>{arrow}</span></span>
          </span>
          <span className={styles.cap}><small>MCap</small>{cap(coin.cap)}</span>
        </span>
      </button>
    );
  }

  return (
    <section className={styles.market} aria-label="Pixel Market visualization" data-pixel-market>
      <div className={styles.toolbar}>
        <div className={styles.modes} role="group" aria-label="Market layout">
          <button type="button" aria-pressed={view === "cards"} onClick={() => setView("cards")}>Pixel cards</button>
          <button type="button" aria-pressed={view === "treemap"} onClick={() => setView("treemap")}>Market cap treemap</button>
        </div>
        <label>Coin limit <select value={count} onChange={(event) => setCount(Number(event.target.value))}>
          {[20, 30, 50].map((limit) => <option key={limit}>{limit}</option>)}
        </select></label>
        <p role="status" className="notranslate" translate="no"><span>{visible.length}</span>{" of "}<span>{count}</span>
          {" coins loaded"}{view === "treemap" && <>{" · "}<span>{tiles.length}</span>{" mapped"}</>}</p>
      </div>

      {view === "cards" ? (
        <div className={styles.wall} data-market-card-grid data-featured={featured.length || undefined} role="group" aria-label="Pixel Market cards">
          {featured.length > 0 && <div className={styles.featured} aria-label="Featured coins">{featured.map((coin) => card(coin))}</div>}
          {ranked.length > 0 && <div className={styles.ranked} data-market-ranked data-overview={count === 20 || undefined}>
            {ranked.map((coin) => card(coin))}
          </div>}
        </div>
      ) : tiles.length ? (
        <div className={styles.board} role="group" aria-label="Pixel Market treemap">
          {tiles.map(({ value, x, y, width, height }) => card(value, true, {
            left: `${x / mapWidth * 100}%`, top: `${y / mapHeight * 100}%`,
            width: `${width / mapWidth * 100}%`, height: `${height / mapHeight * 100}%`,
          }))}
        </div>
      ) : <p>No market caps available to map.</p>}

      <p className={styles.legend}>
        <span>{view === "cards" ? "Card sizes are editorial and are not proportional to market cap." : "Tile area is proportional to market cap."}</span>
        <span>Pixel landscapes are decorative.</span>
      </p>

      <section className={styles.statistics} aria-label="Market statistics">
        <div className={styles.global} aria-label="Global market statistics">
          <strong>Global market</strong>
          <dl>
            <div><dt>Total Market Cap</dt><dd translate="no">{cap(global?.marketCap ?? null)}</dd></div>
            <div><dt>Global 24h volume</dt><dd translate="no">{cap(global?.volume24h ?? null)}</dd></div>
            <div><dt>Coins</dt><dd translate="no">{global?.coinCount == null ? "Unavailable" : formatCount.format(global.coinCount)}</dd></div>
          </dl>
          <small>Global source · <SourceTime value={global?.updatedAt} /></small>
          {global?.status === "stale" && <span className={styles.stale}>Stale global snapshot</span>}
        </div>
        <dl className={styles.subset} aria-label="Shown coins statistics">
          <div><dt>Shown market cap</dt><dd translate="no">{marketCap.value} <small>{marketCap.covered}/{visible.length}</small></dd></div>
          <div><dt>Shown tokens’ 24h volume sum</dt><dd translate="no">{volume.value} <small>{volume.covered}/{visible.length}</small></dd></div>
          <div><dt>Token volume source</dt><dd><small>
            <SourceTime value={earliest} />{latest && latest !== earliest && <> – <SourceTime value={latest} /></>}
            {volumeTimes.length < volume.covered && <> ({volumeTimes.length}/{volume.covered} timed)</>}
          </small></dd></div>
        </dl>
        <ul aria-label="24-hour change legend">
          <li data-tone="up">Gainers</li><li data-tone="down">Losers</li>
          <li data-tone="flat">Neutral</li><li data-tone="unknown">Unavailable</li>
        </ul>
      </section>

      <details className={styles.directory}>
        <summary>Browse all shown coins · <span translate="no">{visible.length}</span></summary>
        <ul>{visible.map((coin) => <li key={coin.id}>
          <button type="button" translate="no" aria-pressed={selected?.id === coin.id} onClick={(event) => {
            triggerRef.current = event.currentTarget;
            setSelection(coin.id);
          }}>
            <strong>{coin.symbol} · {coin.name}</strong><span>{price(coin)}</span>
            <span>Cap {cap(coin.cap)}</span><span data-tone={direction(coin.change)}>{movement(coin)}</span>
          </button>
        </li>)}</ul>
      </details>

      {selected && <section className={styles.drawer} role="region" aria-label="Token details drawer">
        <button ref={closeButtonRef} type="button" className={styles.close} aria-label="Close token details" onClick={() => setSelection(undefined)}>×</button>
        <SelectedToken selected={selected} />
      </section>}
    </section>
  );
}
