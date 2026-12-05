import type { GalaxyCoin } from "./data";

export type Planet = { coin: GalaxyCoin; x: number; y: number; radius: number };
export type Camera = { x: number; y: number; zoom: number };
export const initialCamera: Camera = { x: 0, y: 0, zoom: 1 };
export const galaxyFrame = (portrait: boolean) => portrait ? { width: 615, height: 680 } : { width: 1040, height: 620 };
export function galaxyFit(width: number, height: number, portrait: boolean) {
  const frame = galaxyFrame(portrait);
  return Math.min(width / frame.width, height / frame.height);
}

export function hash(value: string) {
  return Array.from(value).reduce((seed, ch) => Math.imul(seed ^ ch.charCodeAt(0), 16777619), 2166136261) >>> 0;
}

export function placePlanets(coins: GalaxyCoin[], global: boolean, portrait = false): Planet[] {
  const weighted = coins.filter((coin) => coin.cap !== null && Number.isFinite(coin.cap) && coin.cap > 0)
    .sort((a, b) => b.cap! - a.cap! || (a.id < b.id ? -1 : Number(a.id > b.id)));
  if (!weighted.length) return [];
  const planets: Planet[] = [];
  const max = weighted[0].cap!;
  const sun = global ? weighted.find((coin) => coin.id === "bitcoin") : undefined;
  if (sun) planets.push({ coin: sun, x: 0, y: 0, radius: 88 * Math.sqrt(sun.cap! / max) });
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (const coin of weighted) {
    if (coin === sun) continue;
    const radius = 88 * Math.sqrt(coin.cap! / max);
    const seed = hash(coin.id);
    const angle = (seed % 4096) / 4096 * 2 * Math.PI;
    const lane = 138 + ((seed >>> 12) % 133) + radius * .3;
    for (let attempt = 0; ; attempt++) {
      const distance = lane + Math.floor(attempt / 18) * 12;
      const x = Math.cos(angle + attempt * golden) * distance * (portrait ? .88 : 1.62);
      const y = Math.sin(angle + attempt * golden) * distance * (portrait ? 1.04 : .82);
      if (planets.every((other) => Math.hypot(other.x - x, other.y - y) >= other.radius + radius + 9)) {
        planets.push({ coin, x, y, radius });
        break;
      }
    }
  }
  return planets;
}

export function orbitPoint(x: number, y: number, angle: number) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

export const zoomLimit = (zoom: number) => Math.min(16, Math.max(.4, zoom));

export type LabelBox = { x: number; y: number; width: number; height: number };

export function labelSlot(
  x: number, y: number, radius: number, width: number, height: number,
  viewport: { width: number; height: number }, reserved: LabelBox[],
): LabelBox | undefined {
  const gap = 6;
  const corners = [
    [x - width / 2, y + radius + gap], [x + radius + gap, y - height / 2],
    [x - width / 2, y - radius - gap - height], [x - radius - gap - width, y - height / 2],
  ];
  for (const [left, top] of corners) {
    if (left < 3 || top < 3 || left + width > viewport.width - 3 || top + height > viewport.height - 3) continue;
    if (!reserved.some((box) => left < box.x + box.width && left + width > box.x &&
      top < box.y + box.height && top + height > box.y)) return { x: left, y: top, width, height };
  }
}
