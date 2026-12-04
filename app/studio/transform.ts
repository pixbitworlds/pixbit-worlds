import type { Pixels, Size } from "./pixel-data";
import { contains, copyRegion, placeBlock, type Region } from "./selection";

export type Transform = "flipHorizontal" | "flipVertical" | "left" | "right" | "half";

export function transformRegion(pixels: Pixels, size: Size, origin: Region, operation: Transform) {
  const { x, y, width, height } = origin;
  const quarterTurn = operation === "left" || operation === "right";
  const destination = { x, y, width: quarterTurn ? height : width, height: quarterTurn ? width : height };

  if (x + destination.width > size || y + destination.height > size) {
    return { ok: false, reason: "The transformed selection does not fit on the canvas." } as const;
  }

  // Reserve the whole destination, including cells that will become transparent.
  for (let row = y; row < y + destination.height; row++) {
    for (let col = x; col < x + destination.width; col++) {
      if (pixels[row * size + col] !== 0 && !contains(origin, { x: col, y: row })) {
        return { ok: false, reason: "The destination contains pixels outside the selection." } as const;
      }
    }
  }

  const source = copyRegion(pixels, size, origin);
  const transformed: Pixels = Array(width * height);
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      let index: number;
      switch (operation) {
        case "flipHorizontal": index = row * width + width - 1 - col; break;
        case "flipVertical": index = (height - 1 - row) * width + col; break;
        case "left": index = (width - 1 - col) * height + row; break;
        case "right": index = col * height + height - 1 - row; break;
        case "half": index = (height - 1 - row) * width + width - 1 - col; break;
      }
      transformed[index] = source.pixels[row * width + col];
    }
  }

  return { ok: true, destination, pixels: placeBlock(pixels, size, { ...destination, pixels: transformed }, destination, origin) } as const;
}
