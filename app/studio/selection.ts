import type { Pixels, Point, Size } from "./pixel-data";

export type Region = Point & { width: number; height: number };
export type PixelBlock = Pick<Region, "width" | "height"> & { pixels: Pixels };

export function regionBetween(start: Point, end: Point): Region {
  return {
    x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
    width: Math.abs(start.x - end.x) + 1, height: Math.abs(start.y - end.y) + 1,
  };
}

export function contains(region: Region, { x, y }: Point) {
  return x >= region.x && x < region.x + region.width && y >= region.y && y < region.y + region.height;
}

export function place(size: Size, block: Pick<Region, "width" | "height">, point: Point): Region {
  return {
    width: block.width, height: block.height,
    x: Math.min(size - block.width, Math.max(0, point.x)),
    y: Math.min(size - block.height, Math.max(0, point.y)),
  };
}

export function copyRegion(source: Pixels, size: Size, region: Region): PixelBlock {
  const pixels: Pixels = [];
  for (let row = 0; row < region.height; row++) {
    const start = (region.y + row) * size + region.x;
    pixels.push(...source.slice(start, start + region.width));
  }
  return { width: region.width, height: region.height, pixels };
}

function clearRegion(pixels: Pixels, size: Size, region: Region) {
  for (let row = 0; row < region.height; row++) {
    const start = (region.y + row) * size + region.x;
    pixels.fill(0, start, start + region.width);
  }
}

export function deleteRegion(source: Pixels, size: Size, region: Region): Pixels {
  const pixels = source.slice();
  clearRegion(pixels, size, region);
  return pixels;
}

export function placeBlock(source: Pixels, size: Size, block: PixelBlock, destination: Region, origin?: Region): Pixels {
  const pixels = source.slice();
  if (origin) clearRegion(pixels, size, origin);
  for (let row = 0; row < block.height; row++) {
    for (let col = 0; col < block.width; col++) {
      pixels[(destination.y + row) * size + destination.x + col] = block.pixels[row * block.width + col];
    }
  }
  return pixels;
}
