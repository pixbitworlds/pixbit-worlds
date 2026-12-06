"use client";

import { useState } from "react";
import type { GalaxyCoin } from "./galaxy/data";
import { SelectedToken } from "./galaxy/dashboard-panels";
import { changeFormat, direction, priceFormat } from "./galaxy/draw";
import { mapHeight, mapWidth, squarify } from "./treemap";
import styles from "./pixel-market.module.css";

const compactUsd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact" });
const price = (coin: GalaxyCoin) => coin.price === null ? "Unavailable" : priceFormat.format(coin.price);
const cap = (coin: GalaxyCoin) => coin.cap === null ? "Unavailable" : compactUsd.format(coin.cap);
const movement = (coin: GalaxyCoin) => coin.change === null ? "Unavailable" : changeFormat.format(coin.change) + "%";

export function PixelMarket({ coins }: { coins: GalaxyCoin[] }) {
  const [count, setCount] = useState(10);
  const [selection, setSelection] = useState<string>();
  const visible = coins.slice(0, count);
  const selected = visible.find((coin) => coin.id === selection) ?? visible[0];
  const tiles = squarify(visible.map((coin) => ({ id: coin.id, weight: coin.cap ?? 0, value: coin })), mapWidth, mapHeight);

  return (
    <section className={styles.market} aria-label="Pixel Market visualization">
      <div className={styles.toolbar}>
        <label>Coin limit <select value={count} onChange={(event) => setCount(Number(event.target.value))}>
          {[10, 25, 50].map((limit) => <option key={limit}>{limit}</option>)}
        </select></label>
        <p role="status">{visible.length} of {count} coins loaded · {tiles.length} mapped</p>
      </div>
      <div className={styles.explorer}>
        <div className={styles.mapSection}>
          {tiles.length ? <div className={styles.board} role="group" aria-label="Pixel Market treemap">
            {tiles.map(({ id, x, y, width, height, value: coin }, index) => (
              <button key={id} type="button" className={styles.tile} data-tone={direction(coin.change)}
                data-terrain={index % 3} aria-pressed={selected.id === id}
                aria-label={`${coin.symbol}, ${coin.name}, price ${price(coin)}, market cap ${cap(coin)}, 24h change ${movement(coin)}`}
                onClick={() => setSelection(id)}
                style={{ left: `${x / mapWidth * 100}%`, top: `${y / mapHeight * 100}%`,
                  width: `${width / mapWidth * 100}%`, height: `${height / mapHeight * 100}%` }}>
                <span className={styles.scenery} aria-hidden="true"><i /><b /></span>
                <span className={styles.tileInfo} aria-hidden="true">
                  <span className={styles.identity}>
                    {coin.logo && <span className={styles.logo} style={{ backgroundImage: `url("${coin.logo}")` }} />}
                    <strong>{coin.symbol}</strong>
                  </span>
                  <span className={styles.price}>{price(coin)}</span>
                  <span className={styles.move}>{movement(coin)}</span>
                  <span className={styles.cap}><small>Market cap</small>{cap(coin)}</span>
                </span>
              </button>
            ))}
          </div> : <p>No market caps available to map.</p>}
          <p className={styles.legend}>
            <span>Area by market cap · Color by 24h change</span>
            <span>Pixel landscapes are decorative.</span>
          </p>
        </div>
        {selected && <SelectedToken selected={selected} />}
      </div>
      <details className={styles.directory}>
        <summary>Browse all shown coins · {visible.length}</summary>
        <ul>
          {visible.map((coin) => <li key={coin.id}>
            <button type="button" aria-pressed={selected.id === coin.id} onClick={() => setSelection(coin.id)}>
              <strong>{coin.symbol}</strong><span>{coin.price === null ? "Price unavailable" : price(coin)}</span>
              <span>{coin.cap === null ? "Cap unavailable" : `Cap ${cap(coin)}`}</span>
              <span data-tone={direction(coin.change)}>{movement(coin)}</span>
            </button>
          </li>)}
        </ul>
      </details>
    </section>
  );
}
