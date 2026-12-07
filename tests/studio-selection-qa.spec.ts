import { expect, test, type Page } from "@playwright/test";

type Cell = [number, number];
const art = (page: Page) => page.getByLabel("Pixel drawing canvas");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const outline = (page: Page) => page.locator(".selection-outline");
const saved = (page: Page) => expect(page.locator(".studio")).toHaveAttribute("data-storage", "saved");
const summary = (page: Page) => page.getByText("Selection & Move", { exact: true });

async function cell(page: Page, [x, y]: Cell) {
  const box = (await art(page).boundingBox())!;
  const size = Number(await art(page).getAttribute("width"));
  return { x: box.x + (x + .5) * box.width / size, y: box.y + (y + .5) * box.height / size };
}
async function drag(page: Page, from: Cell, to: Cell, release = true) {
  await art(page).scrollIntoViewIfNeeded();
  const start = await cell(page, from), end = await cell(page, to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 4 });
  if (release) await page.mouse.up();
}
async function ink(page: Page, preview = false) {
  return (preview ? page.getByLabel("Composite preview") : art(page)).evaluate((node: HTMLCanvasElement) =>
    Array.from(node.getContext("2d")!.getImageData(0, 0, node.width, node.height).data)
      .flatMap((byte, i) => i % 4 === 3 && byte ? [(i - 3) / 4] : []));
}
async function check(page: Page, expected: number[], preview = false) {
  await expect.poll(() => ink(page, preview)).toEqual(expected);
}
async function open(page: Page) {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/studio");
  await saved(page);
  await page.getByLabel("Canvas size").selectOption("32");
  await summary(page).click();
}
async function persisted(page: Page) {
  return page.evaluate(async () => {
    const request = indexedDB.open("pixbit-worlds-studio");
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<Array<{ size: number; revision: number; layers: Array<{ pixels: number[] }> }>>((resolve, reject) => {
        const read = database.transaction("documents").objectStore("documents").getAll();
        read.onsuccess = () => resolve(read.result);
        read.onerror = () => reject(read.error);
      });
    } finally { database.close(); }
  });
}

test("QA 01–06, 24: reverse corners, no selection history, directions, overlap, clipping and all sizes", async ({ page }) => {
  await open(page);
  for (const size of [64, 16, 128, 32]) {
    await page.getByLabel("Canvas size").selectOption(String(size));
    await button(page, "Selection").click();
    const before = await ink(page);
    for (const [x, y] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]]) {
      await drag(page, [x, y], [size - 1 - x, size - 1 - y]);
      await expect(outline(page)).toHaveAttribute("style", /left: 0%; top: 0%; width: 100%; height: 100%/);
    }
    await check(page, before);
    await expect(button(page, "Undo")).toBeDisabled();
  }
  await button(page, "Pencil").click();
  await drag(page, [10, 10], [10, 10]);
  await drag(page, [12, 10], [12, 10]);
  await button(page, "Selection").click();
  await drag(page, [10, 10], [11, 10]);
  await button(page, "Move").click();
  await drag(page, [10, 10], [11, 10]);
  await check(page, [331]);
  for (const [from, to] of [
    [[11, 10], [8, 10]], [[8, 10], [8, 13]], [[8, 13], [8, 7]], [[8, 7], [15, 7]], [[15, 7], [36, 7]],
  ] as [Cell, Cell][]) {
    await drag(page, from, to);
    await check(page, [to[1] * 32 + Math.min(30, to[0])]);
  }
});

test("QA 07–16, 20–23: keyboard, RGBA, preview, history, PNG and persisted revisions", async ({ page }) => {
  await open(page);
  await page.getByLabel("Import PNG file").setInputFiles({
    name: "sample.png", mimeType: "image/png",
    buffer: Buffer.from(await page.evaluate(() => {
      const png = document.createElement("canvas");
      png.width = png.height = 32;
      const ctx = png.getContext("2d")!;
      ctx.fillStyle = "rgba(32,128,192,0.5)";
      ctx.fillRect(2, 2, 1, 1);
      return Array.from(atob(png.toDataURL().split(",")[1]), (c) => c.charCodeAt(0));
    })),
  });
  await check(page, [66]);
  await saved(page);
  const before = await persisted(page);
  const rgba = before.find((doc) => doc.size === 32)!.layers[0].pixels[66];
  expect(rgba & 0xff).toBe(128);
  await button(page, "Selection").click();
  await drag(page, [2, 2], [3, 2]);
  await art(page).press("Control+c");
  await check(page, [66]);
  expect(await persisted(page)).toEqual(before);
  await button(page, "Undo").click();
  await check(page, []);
  await button(page, "Redo").click();
  await check(page, [66]);

  await button(page, "Rename").click();
  const name = page.getByLabel("Layer name");
  await name.fill("AB");
  await name.press("Home");
  await name.press("Delete");
  await expect(name).toHaveValue("B");
  await name.press("Control+a");
  await name.press("Control+c");
  await name.press("Control+x");
  await name.press("Control+v");
  await expect(name).toHaveValue("B");
  await check(page, [66]);
  await button(page, "Cancel").click();

  await button(page, "Move").click();
  await drag(page, [2, 2], [4, 2], false);
  await check(page, [68], true);
  await art(page).press("Escape");
  await page.mouse.up();
  await check(page, [66]);
  await drag(page, [2, 2], [4, 2]);
  await check(page, [68]);
  await button(page, "Undo").click();
  await check(page, [66]);
  await button(page, "Redo").click();
  await check(page, [68]);

  await art(page).press("Control+x");
  await check(page, []);
  await button(page, "Undo").click();
  await check(page, [68]);
  await button(page, "Redo").click();
  await check(page, []);
  await saved(page);
  const cut = await persisted(page);
  await art(page).press("Control+v");
  await drag(page, [4, 2], [6, 2], false);
  await check(page, [70], true);
  await art(page).press("Escape");
  await page.mouse.up();
  await check(page, []);
  await expect(button(page, "Confirm Paste")).toHaveCount(0);
  await art(page).press("Control+v");
  await drag(page, [4, 2], [6, 2]);
  await check(page, [70], true);
  expect(await persisted(page)).toEqual(cut);

  await page.getByLabel("Export scale").selectOption("1");
  const downloading = page.waitForEvent("download");
  await button(page, "Export PNG").click();
  const stream = await (await downloading).createReadStream();
  const chunks = [];
  for await (const chunk of stream!) chunks.push(chunk);
  expect(await page.evaluate(async (base64) => {
    const blob = await (await fetch("data:image/png;base64," + base64)).blob();
    const image = await createImageBitmap(blob);
    const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    return [image.width, image.height, ctx.getImageData(0, 0, image.width, image.height).data.some(Boolean)];
  }, Buffer.concat(chunks).toString("base64"))).toEqual([32, 32, false]);

  await button(page, "Confirm Paste").click();
  await check(page, [70]);
  await button(page, "Undo").click();
  await check(page, []);
  await button(page, "Redo").click();
  await check(page, [70]);
  await art(page).press("Delete");
  await check(page, []);
  await button(page, "Undo").click();
  await check(page, [70]);
  await button(page, "Redo").click();
  await check(page, []);
  await button(page, "Undo").click();
  await button(page, "Deselect").click();
  await expect(outline(page)).toHaveCount(0);
  await check(page, [70]);
  await saved(page);
  expect((await persisted(page)).find((doc) => doc.size === 32)?.layers[0].pixels[70]).toBe(rgba);
  await page.reload();
  expect(await page.evaluate(() => (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).type)).toBe("reload");
  await saved(page);
  await check(page, [70]);
});

test("QA 17–19, 25–27: layer boundaries, view controls and shared editor", async ({ page }) => {
  await open(page);
  const lower = page.getByRole("button", { name: /^Select layer / }).first();
  const lowerName = (await lower.getAttribute("aria-label"))!;
  await drag(page, [2, 2], [2, 2]);
  await button(page, "Add Layer").click();
  await drag(page, [3, 2], [3, 2]);
  await button(page, "Selection").click();
  await drag(page, [2, 2], [3, 2]);
  await button(page, "Hide Layer").click();
  for (const name of ["Move", "Copy", "Cut", "Paste", "Delete"]) await expect(button(page, name)).toBeDisabled();
  await art(page).press("Delete");
  await button(page, "Show Layer").click();
  await check(page, [66, 67]);
  await button(page, "Delete").click();
  await check(page, [66]);
  await button(page, lowerName).click();
  await expect(outline(page)).toHaveCount(0);
  await page.getByRole("button", { name: /^Select layer / }).first().click();
  await expect(outline(page)).toHaveCount(0);
  await drag(page, [2, 2], [3, 2]);
  await page.getByLabel("Canvas size").selectOption("64");
  await page.getByLabel("Canvas size").selectOption("32");
  await expect(outline(page)).toHaveCount(0);
  await drag(page, [2, 2], [3, 2]);
  await button(page, "Zoom in").click();
  await button(page, "Grid").click();
  await expect(page.locator(".canvas-grid")).toHaveCount(0);
  await button(page, "Pan").click();
  await expect(page.locator(".pan-mode")).toHaveCount(1);
  await button(page, "Fullscreen").click();
  await expect(page.locator(".studio-full")).toHaveCount(1);
  await expect(outline(page)).toBeVisible();
  await button(page, "Exit fullscreen").click();
  await button(page, "Reset zoom").click();
  await button(page, "Pencil").click();
  await page.getByLabel("Mirror Drawing").selectOption("both");
  await drag(page, [5, 5], [5, 5]);
  await check(page, [66, 165, 186, 837, 858]);
  await button(page, "Line").click();
  await drag(page, [8, 8], [10, 8]);
  await check(page, [66, 165, 186, 264, 265, 266, 837, 858]);
  await saved(page);
  await page.goto("/#studio");
  await saved(page);
  await expect(summary(page)).toHaveCount(0);
  await button(page, "Eraser").click();
  await drag(page, [2, 2], [2, 2]);
  await check(page, [165, 186, 264, 265, 266, 837, 858]);
});

test("QA 28–29: mobile touch and guest workflow", async ({ browser }, info) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true, baseURL: info.project.use.baseURL });
  try {
    const page = await context.newPage();
    await page.goto("/studio");
    await saved(page);
    await page.getByLabel("Canvas size").selectOption("32");
    const session = await context.newCDPSession(page);
    async function tap(name: string) {
      const control = button(page, name);
      await expect(control).toBeEnabled();
      await control.scrollIntoViewIfNeeded();
      const point = await control.evaluate((node) => {
        const box = node.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      });
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    async function touch(from: Cell, to: Cell) {
      await art(page).scrollIntoViewIfNeeded();
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [await cell(page, from)] });
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [await cell(page, to)] });
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    await touch([2, 2], [2, 2]);
    await tap("Draw");
    await summary(page).tap();
    await tap("Selection");
    await touch([2, 2], [3, 2]);
    await tap("Move");
    await touch([2, 2], [4, 2]);
    await check(page, [68]);
    await tap("Copy");
    await expect(button(page, "Paste")).toBeEnabled();
    await tap("Paste");
    await touch([4, 2], [6, 2]);
    await tap("Confirm Paste");
    await expect(button(page, "Confirm Paste")).toHaveCount(0);
    await check(page, [68, 70]);
    await tap("Cut");
    await check(page, [68]);
    await tap("Undo");
    await check(page, [68, 70]);
    await tap("Delete");
    await check(page, [68]);
    await tap("Undo");
    await check(page, [68, 70]);
    await saved(page);
    await page.screenshot({ path: ".local-tools/qa-v033/mobile.png", fullPage: true });
    await page.getByLabel("Export scale").selectOption("1");
    const downloading = page.waitForEvent("download", { timeout: 7000 });
    await tap("Export PNG");
    expect((await downloading).suggestedFilename()).toBe("pixbit-32x32.png");
    await page.reload();
    await saved(page);
    await check(page, [68, 70]);
  } finally { await context.close(); }
});

for (const [width, height] of [[320, 844], [390, 844], [1280, 600], [1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) {
  test(`QA 30: open Selection panel at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/studio");
    await saved(page);
    if (await button(page, "Draw").isVisible()) await button(page, "Draw").click();
    await summary(page).click();
    await button(page, "Selection").click();
    await drag(page, [2, 2], [4, 4]);
    await expect(outline(page)).toBeVisible();
    await expect(button(page, "Deselect")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const box = (await art(page).boundingBox())!;
    expect(box.width).toBe(box.height);
    if (width > 730) {
      const status = (await page.locator(".studio-bottom").boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(status.y + 1);
      expect(status.y + status.height).toBeLessThanOrEqual(height + 1);
    }
    if (width === 1920) await page.screenshot({ path: ".local-tools/qa-v033/desktop.png" });
  });
}
