import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const sizes = [16, 32, 64, 128];
const logo = "/logo/photo_5226789691464556786_y.jpg";
const png = resolve("public/worlds/genesis-v02.png");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const selectSize = (page: Page, size: number) => page.getByLabel("Canvas size").selectOption(String(size));
const saved = (page: Page) => expect(page.locator(".studio")).toHaveAttribute("data-storage", "saved");
const canvas = (page: Page) => page.getByLabel("Pixel drawing canvas");

async function readPixels(page: Page) {
  return canvas(page).evaluate((element: HTMLCanvasElement) => {
    const context = element.getContext("2d")!;
    const bytes = context.getImageData(0, 0, element.width, element.height).data;
    return { first: [...bytes.slice(0, 4)], colored: bytes.filter((byte, index) => index % 4 === 3 && byte > 0).length };
  });
}

async function atCell(page: Page, size: number, x: number, y: number) {
  const width = await canvas(page).evaluate((element) => element.getBoundingClientRect().width);
  await canvas(page).click({ position: { x: (x + .5) * width / size, y: (y + .5) * width / size } });
}

test("both editors share draft data and support all four drawing resolutions", async ({ page }) => {
  await page.goto("/#studio");
  await saved(page);
  const initial = (await canvas(page).boundingBox())!.width;

  for (const size of sizes) {
    await selectSize(page, size);
    await expect(canvas(page)).toHaveAttribute("width", String(size));
    expect((await canvas(page).boundingBox())!.width).toBe(initial);
    if (await button(page, "Clear").isEnabled()) await button(page, "Clear").click();
    await button(page, "Pencil").click();
    await atCell(page, size, 0, 0);
    await expect.poll(() => readPixels(page)).toEqual({ first: [247, 147, 26, 255], colored: 1 });
    await button(page, "Undo").click();
    await expect.poll(async () => (await readPixels(page)).colored).toBe(0);
    await button(page, "Redo").click();
    await button(page, "Eraser").click();
    await atCell(page, size, 0, 0);
    await expect.poll(async () => (await readPixels(page)).colored).toBe(0);
    await button(page, "Fill").click();
    await atCell(page, size, 0, 0);
    await expect.poll(async () => (await readPixels(page)).colored).toBe(size * size);
  }

  await button(page, "Grid").click();
  await expect(page.locator(".canvas-grid")).toHaveCount(0);
  await button(page, "Grid").click();
  await expect(page.locator(".canvas-grid")).toHaveCount(1);
  await page.getByRole("link", { name: "Open Studio Pro" }).click();
  await expect(page).toHaveURL(/\/studio$/);
  await saved(page);
  await expect(canvas(page)).toHaveAttribute("width", "128");
  for (const size of sizes) {
    await selectSize(page, size);
    await expect.poll(async () => (await readPixels(page)).colored).toBe(size * size);
  }
  await button(page, "Eyedropper").click();
  await atCell(page, 128, 0, 0);
  await expect(page.getByRole("status")).toContainText("Sampled #F7931A");
  await expect(button(page, "Pencil")).toHaveAttribute("aria-pressed", "true");
});

test("Studio Pro zoom, pan, fullscreen, PNG round trip and autosave", async ({ page }) => {
  await page.goto("/studio");
  await saved(page);
  const base = (await canvas(page).boundingBox())!.width;
  await button(page, "Zoom in").click();
  await expect.poll(async () => (await canvas(page).boundingBox())!.width).toBeGreaterThan(base);
  await button(page, "Pan").click();
  const stage = page.locator(".studio-stage");
  const box = (await stage.boundingBox())!;
  const before = await stage.evaluate((target) => target.scrollTop);
  await page.mouse.move(box.x + box.width / 2, box.y + 120);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 30, { steps: 6 });
  await page.mouse.up();
  expect(await stage.evaluate((target) => target.scrollTop)).toBeGreaterThan(before);
  await button(page, "Pan").click();
  await button(page, "Zoom out").click();
  await expect.poll(async () => (await canvas(page).boundingBox())!.width).toBe(base);
  await button(page, "Fullscreen").click();
  await expect(button(page, "Exit fullscreen")).toBeVisible();
  await button(page, "Exit fullscreen").click();
  await expect(button(page, "Fullscreen")).toBeVisible();

  for (const size of sizes) {
    await selectSize(page, size);
    const chooser = page.waitForEvent("filechooser");
    await button(page, "Import PNG").click();
    await (await chooser).setFiles({ name: "genesis.png", mimeType: "image/png", buffer: await readFile(png) });
    await expect(page.getByRole("status")).toContainText(`PNG imported into the ${size} × ${size}`);
    await saved(page);
    if (size === 16) {
      const standardEvent = page.waitForEvent("download");
      await button(page, "Export PNG").click();
      const standard = await standardEvent;
      expect(standard.suggestedFilename()).toBe("pixbit-16x16@64.png");
      const standardPng = await readFile((await standard.path())!);
      expect([standardPng.readUInt32BE(16), standardPng.readUInt32BE(20), standardPng[25]]).toEqual([1024, 1024, 6]);
    }
    await page.getByLabel("Export scale").selectOption("1");
    const downloadEvent = page.waitForEvent("download");
    await button(page, "Export PNG").click();
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toBe(`pixbit-${size}x${size}.png`);
    const image = await readFile((await download.path())!);
    expect(image.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect([image.readUInt32BE(16), image.readUInt32BE(20), image[25]]).toEqual([size, size, 6]);
  }
  await page.reload();
  await saved(page);
  await expect(canvas(page)).toHaveAttribute("width", "128");
  for (const size of sizes) {
    await selectSize(page, size);
    await expect.poll(async () => (await readPixels(page)).colored).toBeGreaterThan(0);
    expect((await readPixels(page)).first).toEqual([0, 0, 0, 0]);
  }
});

test("one dragged brush stroke is one undo entry, including custom color", async ({ page }) => {
  await page.goto("/studio");
  await saved(page);
  await selectSize(page, 32);
  await page.getByLabel("Brush size").selectOption("4");
  await page.getByLabel("Custom color").fill("#123ABC");
  const box = (await canvas(page).boundingBox())!;
  const x = box.x + box.width / 4;
  const y = box.y + box.height / 4;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + box.width / 3, y, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await readPixels(page)).colored).toBeGreaterThan(16);
  await button(page, "Eyedropper").click();
  await atCell(page, 32, 8, 8);
  await expect(page.getByRole("status")).toContainText("Sampled #123ABC");
  await canvas(page).press("Control+z");
  await expect.poll(async () => (await readPixels(page)).colored).toBe(0);
  await expect(button(page, "Undo")).toBeDisabled();
  await canvas(page).press("Control+Shift+z");
  await expect.poll(async () => (await readPixels(page)).colored).toBeGreaterThan(16);

  const firstStroke = await readPixels(page);
  await page.mouse.move(x, y + box.height / 3);
  await page.mouse.down();
  await button(page, "Undo").dispatchEvent("click");
  await page.mouse.move(x + box.width / 4, y + box.height / 3, { steps: 6 });
  await page.mouse.up();
  await button(page, "Undo").click();
  await expect.poll(() => readPixels(page)).toEqual(firstStroke);
});

for (const [width, height] of [[1280, 600], [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [320, 844], [390, 844]]) {
  test(`drawing desks fit ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const route of ["/#studio", "/studio"]) {
      await page.goto(route);
      await saved(page);
      await expect(page.locator(".site-header .brand img")).toHaveAttribute("src", logo);
      const inspect = () => page.evaluate(() => {
        const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
        const art = rect('canvas[aria-label="Pixel drawing canvas"]');
        const header = rect(".site-header");
        const toolbar = rect(".studio-top");
        const status = rect(".studio-bottom");
        const controls = document.querySelector(".studio-controls")!;
        return {
          square: art.width > 0 && art.width === art.height,
          fitsWidth: document.documentElement.scrollWidth === document.documentElement.clientWidth,
          fitsHeight: toolbar.top >= header.bottom - 1 && art.top >= toolbar.bottom - 1 &&
            art.bottom <= status.top + 1 && status.bottom <= innerHeight + 1 &&
            controls.scrollHeight <= controls.clientHeight + 1,
        };
      });
      await expect.poll(inspect).toMatchObject({
        square: true, fitsWidth: true, ...(width > 730 ? { fitsHeight: true } : {}),
      });
    }
  });
}
