import { expect, test, type Page } from "@playwright/test";
import type { StudioDocument } from "../app/studio/document";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const canvas = (page: Page) => page.getByLabel("Pixel drawing canvas");
const saved = (page: Page) => expect(page.locator(".studio")).toHaveAttribute("data-storage", "saved");
const colors = [0xf7931aff, 0x83cee9ff, 0xffffffff];

async function persisted(page: Page, seed = false): Promise<StudioDocument> {
  return page.evaluate(async ({ seed, colors }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const opening = indexedDB.open("pixbit-worlds-studio");
      opening.onsuccess = () => resolve(opening.result);
      opening.onerror = () => reject(opening.error);
    });
    try {
      return await new Promise<StudioDocument>((resolve, reject) => {
        const tx = db.transaction("documents", seed ? "readwrite" : "readonly");
        const store = tx.objectStore("documents");
        const result = store.get("studio-32");
        let draft: StudioDocument;
        result.onsuccess = () => {
          draft = result.result;
          if (!seed) return;
          draft.layers = colors.map((color, order) => {
            const pixels = Array<number>(32 * 32).fill(0);
            for (const x of [0, 1, 2, 31]) pixels[x] = color;
            return { id: `fixture-${order}`, name: `Artwork ${order}`, order, visible: order !== 2, pixels };
          });
          draft.activeLayerId = draft.layers[2].id;
          store.put(draft);
        };
        tx.oncomplete = () => resolve(draft);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }, { seed, colors });
}

async function setup(page: Page, path: string) {
  await page.goto(path);
  await saved(page);
  await page.getByLabel("Canvas size").selectOption("32");
  const draft = await persisted(page, true);
  await page.reload();
  await saved(page);
  return draft;
}

function edited(draft: StudioDocument, indices?: number[]) {
  return draft.layers.map((layer) => layer.visible ? {
    ...layer,
    pixels: layer.pixels.map((pixel, index) => !indices || indices.includes(index) ? 0 : pixel),
  } : layer);
}

async function expectLayers(page: Page, source: StudioDocument, layers: StudioDocument["layers"], revision: number) {
  await expect.poll(() => persisted(page)).toEqual({ ...source, layers, revision });
}

test("simple eraser clears all visible layers in one stroke even with a hidden active layer", async ({ page }) => {
  const before = await setup(page, "/#studio");
  await expect(page.getByRole("region", { name: "Layers" })).toHaveCount(0);
  await button(page, "Eraser").click();
  const bounds = (await canvas(page).boundingBox())!;
  const cell = bounds.width / 32;
  await page.mouse.move(bounds.x + cell / 2, bounds.y + cell / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 2.5 * cell, bounds.y + cell / 2, { steps: 4 });
  await page.mouse.up();

  const erased = edited(before, [0, 1, 2]);
  await expectLayers(page, before, erased, before.revision + 1);
  await button(page, "Undo").click();
  await expectLayers(page, before, before.layers, before.revision + 2);
  await button(page, "Redo").click();
  await expectLayers(page, before, erased, before.revision + 3);
  await page.reload();
  await saved(page);
  await expectLayers(page, before, erased, before.revision + 3);
  await button(page, "Eraser").click();
  await canvas(page).press("Space");
  await expectLayers(page, before, erased, before.revision + 3); // Already blank, no new history.
  await expect(button(page, "Undo")).toBeDisabled();
});

test("simple Clear preserves hidden layer pixels, metadata and one-step history", async ({ page }) => {
  const before = await setup(page, "/#studio");
  await button(page, "Clear").click();
  const cleared = edited(before);
  await expectLayers(page, before, cleared, before.revision + 1);
  await expect(button(page, "Clear")).toBeDisabled();
  await button(page, "Undo").click();
  await expectLayers(page, before, before.layers, before.revision + 2);
  await button(page, "Redo").click();
  await expectLayers(page, before, cleared, before.revision + 3);
});

test("Studio Pro Eraser and Clear still affect only the visible active layer", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const before = await setup(page, "/studio");
  await expect(button(page, "Clear")).toBeDisabled();
  await button(page, "Eraser").click();
  await canvas(page).press("Space");
  await expectLayers(page, before, before.layers, before.revision);
  await button(page, "Select layer Artwork 1").click();
  const selected = { ...before, activeLayerId: before.layers[1].id };
  await expectLayers(page, selected, before.layers, before.revision + 1);
  await canvas(page).press("Space");
  const single = (clear: boolean) => before.layers.map((layer, order) => order === 1 ? {
    ...layer, pixels: layer.pixels.map((pixel, index) => clear || index === 0 ? 0 : pixel),
  } : layer);
  await expectLayers(page, selected, single(false), before.revision + 2);
  await button(page, "Clear").click();
  await expectLayers(page, selected, single(true), before.revision + 3);
});
