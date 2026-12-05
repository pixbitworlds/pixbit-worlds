export const mapWidth = 900;
export const mapHeight = 600;

export type WeightedItem<T> = { id: string; weight: number; value: T };
export type TreemapTile<T> = WeightedItem<T> & { x: number; y: number; width: number; height: number };

/** Squarify positive weights, with a stable ID tie-breaker independent of feed order. */
export function squarify<T>(items: WeightedItem<T>[], width: number, height: number): TreemapTile<T>[] {
  if (!Number.isFinite(width * height) || width <= 0 || height <= 0 || width * height === 0) return [];
  const sorted = items.filter(({ weight }) => Number.isFinite(weight) && weight > 0)
    .sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : Number(a.id > b.id)));
  if (!sorted.length) return [];

  // Scale by the largest weight to avoid overflow when summing.
  const fractions = sorted.map(({ weight }) => weight / sorted[0].weight);
  const remaining = [...fractions, 0];
  for (let i = sorted.length - 1; i >= 0; i--) remaining[i] += remaining[i + 1];

  const tiles: TreemapTile<T>[] = [];
  let x = 0, y = 0, w = width, h = height;
  let start = 0;
  while (start < sorted.length && w > 0 && h > 0 && remaining[start] > 0) {
    const vertical = w >= h;
    const side = vertical ? h : w;
    const extent = vertical ? w : h;
    const ratio = extent / side;
    const score = (sum: number, last: number) => {
      const share = sum / remaining[start];
      return Math.max(ratio * share * (sum / last), (fractions[start] / sum) / (ratio * share));
    };

    let end = start + 1;
    let sum = fractions[start];
    while (end < sorted.length && fractions[end] > 0) {
      const expanded = sum + fractions[end];
      if (score(expanded, fractions[end]) > score(sum, fractions[end - 1])) break;
      sum = expanded;
      end++;
    }

    const strip = extent * (sum / remaining[start]);
    let offset = 0;
    for (let i = start; i < end; i++) {
      const length = i === end - 1 ? side - offset : Math.min(side - offset, side * (fractions[i] / sum));
      if (length > 0 && strip > 0) {
        tiles.push({
          ...sorted[i], x: vertical ? x : x + offset, y: vertical ? y + offset : y,
          width: vertical ? strip : length, height: vertical ? length : strip,
        });
      }
      offset += length;
    }

    // Scale the remainder directly so very small tiles survive dominant weights.
    const rest = extent * (remaining[end] / remaining[start]);
    if (vertical) { x += strip; w = rest; }
    else { y += strip; h = rest; }
    start = end;
  }

  return tiles;
}
