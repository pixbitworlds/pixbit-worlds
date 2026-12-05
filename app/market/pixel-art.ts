import type { MarketPool } from "./model";

export const longTailLimit = 1_000_000;
export const isLongTail = (pool: MarketPool) => pool.liquidityUsd !== null && pool.liquidityUsd < longTailLimit;

export function tileTone(change: number | null) {
  if (change === null) return "unknown";
  if (change > 0) return "up";
  if (change < 0) return "down";
  return "flat";
}

export const tileColors = { up: "#347d61", down: "#a84c51", flat: "#a56b32", unknown: "#535565" };

export function tileSpan(volume: number | null) {
  if (volume !== null && volume >= 1_000_000) return 3;
  if (volume !== null && volume >= 100_000) return 2;
  return 1;
}

export function exportMarketArt(pools: MarketPool[]) {
  const columns = 6;
  const cell = 16;
  const tiles = [];
  let column = 0;
  let row = 0;
  for (const pool of pools) {
    const span = tileSpan(pool.volume24hUsd);
    if (column + span > columns) {
      row++;
      column = 0;
    }
    tiles.push({ x: column * cell, y: row * cell, width: span * cell, color: tileColors[tileTone(pool.change24h)] });
    column += span;
  }
  const canvas = document.createElement("canvas");
  canvas.width = columns * cell;
  canvas.height = (row + 1) * cell;
  const context = canvas.getContext("2d");
  if (!context) return false;
  context.fillStyle = "#000000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (const { x, y, width, color } of tiles) {
    context.fillStyle = color;
    context.fillRect(x + 1, y + 1, width - 2, cell - 2);
    context.fillStyle = "#000000";
    for (let window = x + 4; window < x + width - 4; window += 5) {
      context.fillRect(window, y + 4, 2, 2);
      context.fillRect(window, y + 9, 2, 2);
    }
  }
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = "pixbit-market-world.png";
  link.click();
  return true;
}
