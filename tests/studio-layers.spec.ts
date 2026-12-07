import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { makeDocument } from "../app/studio/document";
import { composite, layerLimit } from "../app/studio/layers";
import { blank, pack } from "../app/studio/pixel-data";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const art = (page: Page) => page.getByLabel("Pixel drawing canvas");
const preview = (page: Page) => page.getByLabel("Composite preview");
const saved = (page: Page) => expect(page.locator(".studio")).toHaveAttribute("data-storage", "saved");
const layer = (page: Page, name: string) => button(page, `Select layer ${name}`);
const pixels = (canvas: ReturnType<typeof art>) => canvas.evaluate((element: HTMLCanvasElement) =>
  [...element.getContext("2d")!.getImageData(0, 0, element.width, element.height).data]);
const first = async (page: Page) => (await pixels(art(page))).slice(0, 4);
async function rename(page: Page, name: string) {
  await button(page, "Rename").click();
  await page.getByLabel("Layer name").fill(name);
  await button(page, "Save").click();
}

test("RGBA source-over preserves transparency and layer order", () => {
  const doc = makeDocument(16, blank(16));
  const base = doc.layers[0];
  base.pixels[0] = pack(255, 0, 0, 128);
  base.pixels[2] = pack(255, 0, 0);
  const top = { id: "top", name: "Top", order: 1, visible: true, pixels: blank(16) };
  top.pixels[0] = top.pixels[2] = pack(0, 0, 255, 128);
  doc.layers.push(top);
  expect(composite(doc).slice(0, 3)).toEqual([pack(85, 0, 170, 192), 0, pack(127, 0, 128)]);
  top.visible = false;
  expect(composite(doc)).toEqual(base.pixels);
  base.visible = false;
  expect(composite(doc)).toEqual(blank(16));
});

test("128 × 128 translucent layer composition stays within a frame budget", () => {
  const doc = makeDocument(128, blank(128));
  doc.layers = Array.from({ length: layerLimit }, (_, order) => ({
    id: `bench-${order}`, name: "Benchmark", visible: true, order,
    pixels: Array.from({ length: 128 * 128 }, (_, index) => pack(index & 255, order * 12, 77, 32 + (index % 32))),
  }));
  doc.activeLayerId = doc.layers[0].id;
  for (let index = 0; index < 10; index++) composite(doc);
  const times = Array.from({ length: 40 }, () => {
    const start = performance.now();
    composite(doc);
    return performance.now() - start;
  }).sort((left, right) => left - right);
  const median = times[20];
  const p95 = times[37];
  console.log(`${layerLimit} layers: median ${median.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms; ${layerLimit * 128 * 128 * 4} raw RGBA bytes.`);
  expect(p95).toBeLessThan(16.7);
});

test("layer actions, active editing, live stroke and PNG share one composite", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/studio");
  await saved(page);
  await page.getByLabel("Canvas size").selectOption("32");
  await expect(button(page, "Delete Layer")).toBeDisabled();
  await button(page, "Fill").click();
  await art(page).click();
  await expect.poll(() => first(page)).toEqual([247, 147, 26, 255]);
  await button(page, "Add Layer").click();
  await expect(layer(page, "Layer 2")).toHaveAttribute("aria-pressed", "true");
  expect(await first(page)).toEqual([247, 147, 26, 255]);
  await rename(page, "Blue");
  await button(page, "Undo").click();
  await expect(layer(page, "Layer 2")).toBeVisible();
  await button(page, "Redo").click();
  await expect(layer(page, "Blue")).toBeVisible();
  await button(page, "Ice blue").click();
  await art(page).click();
  await expect.poll(() => first(page)).toEqual([131, 206, 233, 255]);
  await layer(page, "Layer 1").click();
  await expect(button(page, "Eyedropper")).toBeVisible();
  await button(page, "Eyedropper").click();
  await art(page).click();
  await expect(page.getByRole("status")).toContainText("#83CEE9");
  await layer(page, "Blue").click();
  await button(page, "Move Down").click();
  await expect.poll(() => first(page)).toEqual([247, 147, 26, 255]);
  await button(page, "Move Up").click();
  await button(page, "Hide Layer").click();
  await expect(button(page, "Import PNG")).toBeDisabled();
  await expect(button(page, "Clear")).toBeDisabled();
  await expect.poll(() => first(page)).toEqual([247, 147, 26, 255]);
  await button(page, "White").click();
  await art(page).click();
  await button(page, "Show Layer").click();
  await expect.poll(() => first(page)).toEqual([131, 206, 233, 255]);
  await button(page, "Delete Layer").click();
  await expect(layer(page, "Blue")).toHaveCount(0);
  await button(page, "Undo").click();
  await expect(layer(page, "Blue")).toHaveAttribute("aria-pressed", "true");

  const box = (await art(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 4, box.y + box.height / 4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 4, { steps: 5 });
  await expect.poll(async () => {
    const data = await pixels(preview(page));
    return data.some((value, index) => index % 4 === 0 && value === 255);
  }).toBe(true);
  await expect(button(page, "Delete Layer")).toBeDisabled();
  await expect(button(page, "Undo")).toBeDisabled();
  await page.mouse.up();
  await saved(page);
  await expect.poll(() => pixels(preview(page))).toEqual(await pixels(art(page)));
  await button(page, "Hide Layer").click();

  await page.getByLabel("Export scale").selectOption("1");
  const download = page.waitForEvent("download");
  await button(page, "Export PNG").click();
  const data = await readFile((await (await download).path())!);
  expect([data.readUInt32BE(16), data.readUInt32BE(20), data[25]]).toEqual([32, 32, 6]);
  const decoded = await page.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/png" }));
    const canvas = new OffscreenCanvas(32, 32);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return [...ctx.getImageData(0, 0, 32, 32).data];
  }, [...data]);
  expect(decoded).toEqual(await pixels(preview(page)));
  expect(decoded.slice(0, 4)).toEqual([247, 147, 26, 255]);
  await saved(page);
  await page.reload();
  await saved(page);
  await expect(layer(page, "Blue")).toHaveAttribute("aria-pressed", "true");
  await expect(layer(page, "Blue")).toContainText("Hidden");
  expect(await page.getByRole("region", { name: "Layers" }).getByRole("button", { name: /Select layer/ }).allTextContents())
    .toEqual(["BlueHidden", "Layer 1"]);
});

test("PNG import touches only the visible active layer and both studios keep the stack", async ({ page }) => {
  await page.goto("/studio");
  await saved(page);
  await page.getByLabel("Canvas size").selectOption("64");
  await button(page, "Fill").click();
  await art(page).click();
  await button(page, "Layers").click();
  await button(page, "Add Layer").click();
  await rename(page, "Imported");
  await page.getByLabel("Import PNG file").setInputFiles("public/worlds/genesis-v02.png");
  await expect(page.getByRole("status")).toContainText("PNG imported");
  await button(page, "Undo").click();
  await expect.poll(() => first(page)).toEqual([247, 147, 26, 255]);
  await button(page, "Redo").click();
  await saved(page);
  const imported = await pixels(art(page));
  await page.goto("/#studio");
  await saved(page);
  await expect(page.getByRole("status")).toContainText("Editing: Imported");
  expect(await pixels(art(page))).toEqual(imported);
  await expect(page.getByLabel("Composite preview")).toHaveCount(0);
  await button(page, "Pencil").click();
  await art(page).click();
  await saved(page);
  await page.goto("/studio");
  await saved(page);
  await button(page, "Layers").click();
  await expect(layer(page, "Imported")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Hide Layer").click();
  await expect.poll(() => first(page)).toEqual([247, 147, 26, 255]);
});

test("layer cap, desktop panel placement and mobile toggles", async ({ page }, info) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/studio");
  await saved(page);
  await page.getByLabel("Canvas size").selectOption("128");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("HeapProfiler.collectGarbage");
  const memoryBefore = (await cdp.send("Runtime.getHeapUsage")).usedSize;
  for (let count = 1; count < layerLimit; count++) await button(page, "Add Layer").click();
  await expect(button(page, "Add Layer")).toBeDisabled();
  await expect(page.getByRole("region", { name: "Layers" }).getByRole("button", { name: /Select layer/ })).toHaveCount(layerLimit);
  await saved(page);
  await cdp.send("HeapProfiler.collectGarbage");
  const memoryAfter = (await cdp.send("Runtime.getHeapUsage")).usedSize;
  console.log(`128 × 128 editor after adding ${layerLimit - 1} layers: browser JS heap delta ${memoryAfter - memoryBefore} bytes (includes UI and history).`);
  await cdp.detach();
  const left = await preview(page).boundingBox();
  const middle = await art(page).boundingBox();
  const right = await page.getByRole("region", { name: "Layers" }).boundingBox();
  expect(left!.x + left!.width).toBeLessThan(middle!.x);
  expect(middle!.x + middle!.width).toBeLessThan(right!.x);
  await page.getByLabel("Canvas size").selectOption("16");
  await button(page, "Add Layer").click();
  await rename(page, "Details");
  await saved(page);
  await page.screenshot({ path: info.outputPath("desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, "Layers").click();
  await expect(layer(page, "Details")).toBeVisible();
  await expect(preview(page)).toBeHidden();
  await page.screenshot({ path: info.outputPath("mobile-layers.png"), fullPage: true });
  await button(page, "Preview").click();
  await expect(preview(page)).toBeVisible();
  expect((await art(page).boundingBox())!.y).toBeLessThan((await preview(page).boundingBox())!.y);
  await page.screenshot({ path: info.outputPath("mobile.png"), fullPage: true });
});
