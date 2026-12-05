import { expect, test } from "@playwright/test";
import { mergePixels, type Pixel, type Snapshot } from "../app/market/collab/board";

const snapshot: Snapshot = { revision: 3, writesEnabled: false, pixels: [{ x: 0, y: 0, color: 0, revision: 3 }] };
const pixel = (revision: number, color: number, x = 0): Pixel => ({ x, y: 0, color, revision });

test("collaborative snapshot applies buffered events in order and ignores duplicates", () => {
  expect(mergePixels(snapshot, [pixel(5, 1, 1), pixel(4, 2), pixel(3, 6), pixel(5, 1, 1)]))
    .toEqual({ ...snapshot, revision: 5, pixels: [pixel(4, 2), pixel(5, 1, 1)] });
  expect(snapshot.pixels).toEqual([pixel(3, 0)]);
});

test("a missing collaborative revision requires a resync", () => {
  expect(mergePixels(snapshot, [pixel(5, 2)])).toBeUndefined();
});
