import { blank, fromHex, sizes, type Pixels, type Size } from "../../studio/pixel-data";

export function worldTemplate(mint: string, volume: number | null, liquidity: number | null): Record<Size, Pixels> {
  const scene = blank(16);
  const sky = fromHex("#101527");
  const brick = fromHex("#423056");
  const amber = fromHex("#F7931A");
  const glow = fromHex("#FFF2C9");
  const height = (value: number | null) => value === null ? 2 : Math.min(9, 2 + Math.floor(Math.log10(1 + value)));
  const hash = Array.from(mint).reduce((value, ch) => Math.imul(value ^ ch.charCodeAt(0), 16777619), 2166136261);
  for (let x = 0; x < 16; x++) {
    const tower = x < 8 ? height(liquidity) : height(volume);
    const roof = 14 - tower + ((hash >>> (Math.floor(x / 2) * 3)) & 3);
    for (let y = 0; y < 16; y++) {
      scene[y * 16 + x] = y >= 14 ? (y === 14 ? amber : brick)
        : y >= roof ? (x % 2 === 1 && y % 3 === 1 ? glow : brick)
        : ((hash >>> ((x + y * 7) % 32)) & 7) === 1 ? glow : sky;
    }
  }
  function scale(size: Size): Pixels {
    const factor = size / 16;
    return blank(size).map((_, i) => scene[Math.floor(i / size / factor) * 16 + Math.floor((i % size) / factor)]);
  }
  return { [sizes[0]]: scene, [sizes[1]]: scale(32), [sizes[2]]: scale(64), [sizes[3]]: scale(128) };
}
