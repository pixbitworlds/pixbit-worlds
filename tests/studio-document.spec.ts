import { expect, test } from "@playwright/test";
import { activePixels, commitContent, commitPixels, historyLimit, makeDocument, openHistory, redoDocument,
  undoDocument, validateDocument } from "../app/studio/document";
import { blank, canvasPoint, drawLine, flood, fromHex, sizes, stamp } from "../app/studio/pixel-data";

for (const size of sizes) {
  test(`logical raster and document history at ${size} × ${size}`, () => {
    const initial = openHistory(makeDocument(size, blank(size)));
    const pixels = blank(size);
    const bounds = { left: -45, top: 36, width: 360, height: 360 };
    expect(canvasPoint(314, 395, bounds, size)).toEqual({ x: size - 1, y: size - 1 });
    drawLine(pixels, size, { x: 0, y: 0 }, { x: size - 1, y: size - 1 }, fromHex("#F7931A"), 1);
    expect(pixels.filter(Boolean)).toHaveLength(size);
    stamp(pixels, size, 0, 0, 0, 1);
    expect(pixels[0]).toBe(0);
    expect(flood(blank(size), size, { x: 0, y: 0 }, 255).every((pixel) => pixel === 255)).toBe(true);
    const edited = commitPixels(initial, pixels);
    expect(edited.past).toHaveLength(1);
    expect(edited.current.revision).toBe(1);
    expect(commitPixels(edited, pixels.slice())).toBe(edited);
    const undone = undoDocument(edited);
    expect(activePixels(undone.current)).toEqual(blank(size));
    expect(undone.current.revision).toBe(2);
    expect(activePixels(redoDocument(undone).current)).toEqual(pixels);
    expect(redoDocument(undone).current.revision).toBe(3);
  });
}

test("history supports layer operations and retains a maximum of 40 entries", () => {
  let draft = openHistory(makeDocument(16, blank(16)));
  const layer = { id: "top", order: 1, name: "Top", visible: false, pixels: blank(16) };
  draft = commitContent(draft, { activeLayerId: layer.id, layers: [...draft.current.layers, layer] });
  expect(validateDocument(draft.current, 16).activeLayerId).toBe("top");
  expect(undoDocument(draft).current.layers).toHaveLength(1);
  expect(redoDocument(undoDocument(draft)).current.layers).toHaveLength(2);

  for (let index = 1; index <= historyLimit + 5; index++) {
    const pixels = blank(16);
    pixels[0] = index;
    draft = commitPixels(draft, pixels);
  }
  expect(draft.past).toHaveLength(historyLimit);
  const undone = undoDocument(draft);
  expect(commitPixels(undone, blank(16)).future).toHaveLength(0);
  expect(() => validateDocument({ ...draft.current, activeLayerId: "missing" }, 16)).toThrow();
  expect(() => validateDocument({ ...draft.current, schemaVersion: 99 }, 16)).toThrow();
});
