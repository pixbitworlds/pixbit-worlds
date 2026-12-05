export const side = 32;
export type Pixel = { x: number; y: number; color: number; revision: number };
export type Snapshot = { revision: number; writesEnabled: boolean; pixels: Pixel[] };

export function mergePixels(snapshot: Snapshot, events: Pixel[]): Snapshot | undefined {
  const pixels = new Map(snapshot.pixels.map((p) => [p.y * side + p.x, p]));
  let revision = snapshot.revision;
  for (const pixel of [...events].sort((a, b) => a.revision - b.revision)) {
    if (pixel.revision <= revision) continue;
    if (pixel.revision !== revision + 1) return undefined;
    revision = pixel.revision;
    pixels.set(pixel.y * side + pixel.x, pixel);
  }
  return { ...snapshot, revision, pixels: [...pixels.values()] };
}
