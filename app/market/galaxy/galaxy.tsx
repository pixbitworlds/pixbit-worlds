"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { GalaxyCoin } from "./data";
import { GalaxyCanvas } from "./canvas";
import { MarketDetails, MarketOverview } from "./dashboard-panels";
import { galaxyFit, initialCamera, orbitPoint, placePlanets, zoomLimit } from "./geometry";
import styles from "./galaxy.module.css";

const coinLimits = [10, 25, 50] as const;
const maxCoins = coinLimits[2];

export function Galaxy({ coins, global }: { coins: GalaxyCoin[]; global: boolean }) {
  const [count, setCount] = useState<number>(coinLimits[0]);
  const [query, setQuery] = useState("");
  const [id, setId] = useState(global && coins.some((coin) => coin.id === "bitcoin") ? "bitcoin" : coins[0]?.id);
  const [labelChoice, setLabelChoice] = useState<"auto" | "all" | "off">("auto");
  const [narrowMap, setNarrowMap] = useState(false);
  const labels = labelChoice === "all" || (labelChoice === "auto" && !narrowMap);
  const [paths, setPaths] = useState(false);
  const [orbits, setOrbits] = useState(true);
  const [auto, setAuto] = useState(false);
  const [full, setFull] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reduce, setReduce] = useState(false);
  const [portrait, setPortrait] = useState(false);
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const camera = useRef({ ...initialCamera });
  const angle = useRef(0);
  const redraw = useRef<() => void>(() => {});
  const layout = useMemo(() => placePlanets(coins, global, portrait), [coins, global, portrait]);
  const pinned = count === maxCoins ? coins.slice(maxCoins).find((coin) => coin.id === id) : undefined;
  const visible = pinned ? [...coins.slice(0, count - 1), pinned] : coins.slice(0, count);
  const visibleIds = new Set(visible.map((coin) => coin.id));
  const planets = layout.filter((planet) => visibleIds.has(planet.coin.id));
  const selected = visible.find((coin) => coin.id === id) ?? visible[0];
  const term = query.trim().toLowerCase();
  const matches = term ? coins.filter((coin) => [coin.name, coin.symbol, coin.id].some((field) => field.toLowerCase().includes(term))) : [];
  const unavailable = visible.filter((coin) => coin.cap === null);

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const narrow = matchMedia("(max-width: 780px)");
    const compact = matchMedia("(max-width: 400px)");
    const preferences = () => setReduce(media.matches);
    const resize = () => { setPortrait(narrow.matches); setNarrowMap(compact.matches); };
    const fullscreen = () => setFull(document.fullscreenElement === section.current);
    media.addEventListener("change", preferences);
    narrow.addEventListener("change", resize);
    compact.addEventListener("change", resize);
    document.addEventListener("fullscreenchange", fullscreen);
    preferences();
    resize();
    return () => {
      media.removeEventListener("change", preferences);
      narrow.removeEventListener("change", resize);
      compact.removeEventListener("change", resize);
      document.removeEventListener("fullscreenchange", fullscreen);
    };
  }, []);

  function focusCoin(coin: GalaxyCoin) {
    const index = coins.indexOf(coin);
    if (index >= count) setCount(coinLimits.find((limit) => index < limit) ?? maxCoins);
    setId(coin.id);
    setQuery("");
    const planet = layout.find(({ coin: plotted }) => plotted.id === coin.id);
    if (!planet || !stage.current) return;
    const fit = galaxyFit(stage.current.clientWidth, stage.current.clientHeight, portrait);
    const zoom = zoomLimit(Math.max(1, 15 / (planet.radius * fit)));
    const point = orbitPoint(planet.x, planet.y, angle.current);
    camera.current = { zoom, x: -point.x * zoom * fit, y: -point.y * zoom * fit };
    setAuto(false);
    redraw.current();
  }

  async function toggleFullscreen() {
    if (expanded) { setExpanded(false); return; }
    if (full) { await document.exitFullscreen(); return; }
    try {
      if (!section.current?.requestFullscreen) throw Error();
      await section.current.requestFullscreen();
    } catch {
      setExpanded(true);
    }
  }

  function zoom(multiplier: number) {
    const current = camera.current;
    const next = zoomLimit(current.zoom * multiplier);
    camera.current = { zoom: next, x: current.x * next / current.zoom, y: current.y * next / current.zoom };
    redraw.current();
  }

  return (
    <section ref={section} aria-label="PIXBIT Galaxy visualization" className={styles.galaxy} data-global={global}
      data-expanded={expanded || full} onKeyDown={(event) => {
        if (event.key === "Escape") { setExpanded(false); setQuery(""); }
      }}>
      <MarketOverview coins={visible} selected={selected} pick={focusCoin} />
      <div className={styles.center}>
        <div className={styles.toolbar}>
          <div className={styles.search}><label>Find a coin
            <input type="search" value={query} placeholder="Name or symbol" onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter" && matches[0]) focusCoin(matches[0]); }} />
            </label>
            {term && <span className={styles.matches} role="group" aria-label="Search results">
              <span role="status">{matches.length ? `${matches.length} matches` : "No matching coins"}</span>
              {matches.map((coin) => <button key={coin.id} type="button" onClick={() => focusCoin(coin)}>
                {coin.symbol} · {coin.name}
              </button>)}
            </span>}
          </div>
          <label>Coin limit<select value={count} onChange={(event) => {
            setCount(Number(event.target.value));
            camera.current = { ...initialCamera };
            redraw.current();
          }}>
            {coinLimits.map((limit) => <option key={limit}>{limit}</option>)}
          </select></label>
          <div className={styles.actions} aria-label="Camera controls" role="group">
            <button type="button" aria-label="Zoom in" onClick={() => zoom(1.25)}>+</button>
            <button type="button" aria-label="Zoom out" onClick={() => zoom(.8)}>−</button>
            <button type="button" onClick={() => { camera.current = { ...initialCamera }; angle.current = 0; redraw.current(); }}>Reset</button>
            <button type="button" aria-pressed={expanded || full} onClick={() => void toggleFullscreen()}>
              {expanded || full ? "Exit fullscreen" : "Fullscreen"}
            </button>
          </div>
        </div>
        <div className={styles.options} aria-label="Galaxy display options" role="group">
          <label><input type="checkbox" checked={auto && !reduce} disabled={reduce} onChange={(event) => setAuto(event.target.checked)} />Auto Orbit</label>
          <label><input type="checkbox" checked={labels} onChange={(event) => setLabelChoice(event.target.checked ? "all" : "off")} />Labels</label>
          <label><input type="checkbox" checked={paths} onChange={(event) => setPaths(event.target.checked)} />Paths</label>
          <label><input type="checkbox" checked={orbits} onChange={(event) => setOrbits(event.target.checked)} />Orbits</label>
          <span role="status">{visible.length} of {count} coins loaded · {planets.length} plotted</span>
        </div>
        <div className={styles.stage} ref={stage}>
          <GalaxyCanvas view={{ planets, global, portrait, selected: selected?.id ?? "", labels, focusedLabels: narrowMap && !labels, paths, orbits, auto: auto && !reduce }}
            onPick={setId} cameraRef={camera} invalidateRef={redraw} angle={angle} />
        </div>
        <p className={styles.legend}>Disk area represents market cap. Green is up, red is down, slate is flat, and muted violet means change unavailable.{global && " The orange Bitcoin sun is a reference point."} Orbits and paths are decorative.</p>
        {!!unavailable.length && <details className={styles.unavailable}>
          <summary>{unavailable.length} coins without a usable market cap</summary>
          {unavailable.map((coin) => <button key={coin.id} type="button" onClick={() => focusCoin(coin)}>{coin.symbol} · {coin.name}</button>)}
        </details>}
      </div>
      <MarketDetails coins={visible} selected={selected} pick={focusCoin} />
    </section>
  );
}
