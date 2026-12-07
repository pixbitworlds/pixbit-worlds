export const sizes = [16, 32, 64, 128] as const;
export type Size = (typeof sizes)[number];
export type Pixels = number[];
export type Point = { x: number; y: number };

export function canvasPoint(
  clientX: number, clientY: number, bounds: Pick<DOMRect, "left" | "top" | "width" | "height">, size: Size,
): Point {
  const cell = (offset: number, length: number) =>
    Math.min(size - 1, Math.max(0, Math.floor(offset / length * size)));
  return { x: cell(clientX - bounds.left, bounds.width), y: cell(clientY - bounds.top, bounds.height) };
}
type LegacyDrafts = Record<Size, Pixels>;

export const palette = [
  ["Bitcoin orange", "#F7931A"], ["Gold", "#FFD073"], ["Ivory", "#FFF0C9"], ["White", "#FFFFFF"],
  ["Ember", "#C7552D"], ["Brick", "#713440"], ["Violet", "#664F90"], ["Black", "#000000"],
  ["Mint", "#81C49A"], ["Teal", "#357D85"], ["Ice blue", "#83CEE9"], ["Slate", "#464D67"],
];
export const legacyKey = "pixbit-worlds:studio:v1";
export const draftPrefix = "pixbit-worlds:studio:v2:";
export const sizeKey = draftPrefix + "size";

export function blank(size: Size): Pixels {
  return Array<number>(size * size).fill(0);
}

export function pack(red: number, green: number, blue: number, alpha = 255): number {
  return alpha ? ((red << 24) | (green << 16) | (blue << 8) | alpha) >>> 0 : 0;
}

export function fromHex(color: string): number {
  return (Number.parseInt(color.slice(1), 16) * 256 + 255) >>> 0;
}

export function toHex(value: number): string {
  return "#" + (value >>> 8).toString(16).padStart(6, "0").toUpperCase();
}

function sample(): Pixels {
  const sprite = [
    "................", "......3333......", "....33111133....", "...3111111113...",
    "...3111111113...", "..311222222113..", "..312AAWAWA213..", "..312AAWAWA213..",
    "..312AAAAAA213..", "...3122222213...", "...3311111333...", "....3133313.....",
    ".....31113......", ".....33.33......", "................", "................",
  ];
  const colors: Record<string, number> = { "1": 1, "2": 5, "3": 3, A: 10, W: 4 };
  return Array.from(sprite.join(""), (symbol) => legacyColor(colors[symbol] ?? 0));
}

function legacyColor(value: number): number {
  return value ? fromHex(palette[value - 1][1]) : 0;
}

export function newDrafts(): LegacyDrafts {
  return { 16: sample(), 32: blank(32), 64: blank(64), 128: blank(128) };
}

function parseJSON(raw: string | null): unknown {
  try { return raw === null ? null : JSON.parse(raw); } catch { return null; }
}

export function readPixels(raw: string | null, size: Size): Pixels | undefined {
  const value = parseJSON(raw);
  if (Array.isArray(value) && value.length === size * size &&
      value.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffffffff)) return value;
}

export function loadDrafts(storage: Storage): { drafts: LegacyDrafts; size: Size } {
  const drafts = newDrafts();
  const legacy = parseJSON(storage.getItem(legacyKey)) as { size?: Size; pixels?: Partial<Record<Size, unknown>> } | null;
  for (const size of sizes) {
    const saved = readPixels(storage.getItem(draftPrefix + size), size);
    const old = legacy?.pixels?.[size];
    if (saved) drafts[size] = saved;
    else if (Array.isArray(old) && old.length === size * size &&
      old.every((n) => Number.isInteger(n) && n >= 0 && n <= palette.length)) {
      drafts[size] = old.map(legacyColor);
    }
  }
  const lastSize = Number(storage.getItem(sizeKey) ?? legacy?.size) as Size;
  return { drafts, size: sizes.includes(lastSize) ? lastSize : 16 };
}

export function stamp(pixels: Pixels, size: Size, x: number, y: number, value: number, brush: number) {
  const offset = Math.floor((brush - 1) / 2);
  for (let row = Math.max(0, y - offset); row < Math.min(size, y - offset + brush); row++) {
    for (let col = Math.max(0, x - offset); col < Math.min(size, x - offset + brush); col++) {
      pixels[row * size + col] = value;
    }
  }
}

export function drawLine(pixels: Pixels, size: Size, from: Point, to: Point, value: number, brush: number) {
  visitLine(from, to, (x, y) => stamp(pixels, size, x, y, value, brush));
}

export function visitLine(from: Point, to: Point, visit: (x: number, y: number) => void) {
  let { x, y } = from;
  const dx = Math.abs(to.x - x);
  const dy = -Math.abs(to.y - y);
  const stepX = x < to.x ? 1 : -1;
  const stepY = y < to.y ? 1 : -1;
  let error = dx + dy;
  while (true) {
    visit(x, y);
    if (x === to.x && y === to.y) return;
    const twice = 2 * error;
    if (twice >= dy) { error += dy; x += stepX; }
    if (twice <= dx) { error += dx; y += stepY; }
  }
}

export function flood(source: Pixels, size: Size, point: Point, value: number): Pixels {
  const start = point.y * size + point.x;
  const original = source[start];
  if (original === value) return source;
  const pixels = source.slice();
  const pending = [start];
  pixels[start] = value;
  while (pending.length) {
    const index = pending.pop()!;
    const column = index % size;
    for (const next of [
      column > 0 ? index - 1 : -1, column < size - 1 ? index + 1 : -1,
      index - size, index + size,
    ]) {
      if (pixels[next] !== original) continue;
      pixels[next] = value;
      pending.push(next);
    }
  }
  return pixels;
}

export const maxExportEdge = 2048;
export const exportScales = [1, 2, 4, 8, 16, 32, 64] as const;
export type ExportScale = (typeof exportScales)[number];

export function standardExportScale(size: Size): ExportScale {
  return (1024 / size) as ExportScale;
}

export function scalePixels(pixels: Pixels, size: number, scale: number): Pixels {
  if (scale === 1) return pixels;
  const edge = size * scale;
  const scaled = new Array<number>(edge * edge);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const value = pixels[y * size + x];
      const originX = x * scale;
      const originY = y * scale;
      for (let dy = 0; dy < scale; dy++) {
        const row = (originY + dy) * edge + originX;
        for (let dx = 0; dx < scale; dx++) scaled[row + dx] = value;
      }
    }
  }
  return scaled;
}

export function paint(canvas: HTMLCanvasElement, pixels: Pixels, size: number) {
  const context = canvas.getContext("2d");
  if (!context) return;
  context.imageSmoothingEnabled = false;
  const image = context.createImageData(size, size);
  for (let index = 0; index < pixels.length; index++) {
    const value = pixels[index];
    const offset = index * 4;
    image.data[offset] = value >>> 24;
    image.data[offset + 1] = (value >>> 16) & 255;
    image.data[offset + 2] = (value >>> 8) & 255;
    image.data[offset + 3] = value & 255;
  }
  context.putImageData(image, 0, 0);
}

export async function decodePng(file: File, size: Size): Promise<Pixels> {
  const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (signature.length !== 8 || !signature.every((byte, index) =>
    byte === [137, 80, 78, 71, 13, 10, 26, 10][index])) throw new Error("Select a PNG image.");
  const bitmap = await createImageBitmap(file);
  try {
    const output = document.createElement("canvas");
    output.width = output.height = size;
    const context = output.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Image import is unavailable.");
    context.imageSmoothingEnabled = false;
    const scale = size / Math.max(bitmap.width, bitmap.height);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    context.drawImage(bitmap, Math.floor((size - width) / 2), Math.floor((size - height) / 2), width, height);
    const { data } = context.getImageData(0, 0, size, size);
    return Array.from({ length: size * size }, (_, index) => {
      const offset = index * 4;
      return pack(data[offset], data[offset + 1], data[offset + 2], data[offset + 3]);
    });
  } finally {
    bitmap.close();
  }
}
