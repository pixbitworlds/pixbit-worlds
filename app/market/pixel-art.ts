import type { MarketPool } from "./model";
import { mapHeight, mapWidth, squarify, type WeightedItem } from "./treemap";

export const longTailLimit = 1_000_000;
export const isLongTail = (pool: MarketPool) => pool.liquidityUsd !== null && pool.liquidityUsd < longTailLimit;

export function tileTone(change: number | null) {
  if (change === null || !Number.isFinite(change)) return "unknown";
  if (change > 0) return "up";
  if (change < 0) return "down";
  return "flat";
}

const signedPercent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, signDisplay: "exceptZero" });

export function formatChange(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "Unavailable";
  if (value === 0) return "0%";
  if (Math.abs(value) < 0.01) return value > 0 ? "<0.01%" : ">-0.01%";
  return signedPercent.format(value) + "%";
}

export const tileColors = { up: "#23583d", down: "#793536", flat: "#4b4945", unknown: "#303446" };

export function marketTiles(pools: MarketPool[]) {
  const tokens = new Map<string, WeightedItem<MarketPool>>();
  for (const pool of pools) {
    const mint = pool.base?.address;
    const weight = pool.marketCapUsd;
    if (!mint || weight === null || !Number.isFinite(weight) || weight <= 0) continue;
    const current = tokens.get(mint);
    if (!current || pool.rank < current.value.rank) tokens.set(mint, { id: mint, weight, value: pool });
  }
  return squarify([...tokens.values()], mapWidth, mapHeight);
}

export function exportMarketArt(tiles: ReturnType<typeof marketTiles>) {
  const canvas = document.createElement("canvas");
  canvas.width = 180;
  canvas.height = 120;
  const context = canvas.getContext("2d");
  if (!context) return false;
  context.fillStyle = "#000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (const { x, y, width, height, value } of tiles) {
    const left = Math.round(x * canvas.width / mapWidth);
    const top = Math.round(y * canvas.height / mapHeight);
    const right = Math.round((x + width) * canvas.width / mapWidth);
    const bottom = Math.round((y + height) * canvas.height / mapHeight);
    context.fillStyle = tileColors[tileTone(value.change24h)];
    context.fillRect(left, top, right - left, bottom - top);
    if (right - left >= 10 && bottom - top >= 10) {
      context.fillStyle = "#000";
      for (let px = left + 3; px < right - 3; px += 5) {
        for (let py = top + 3; py < bottom - 3; py += 5) context.fillRect(px, py, 1, 1);
      }
    }
  }
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = "pixbit-market-world.png";
  link.click();
  return true;
}
