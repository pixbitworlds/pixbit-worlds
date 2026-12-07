import { expect, test, type Page } from "@playwright/test";
import { blank, sizes } from "../app/studio/pixel-data";
import { copyRegion, place, placeBlock, regionBetween } from "../app/studio/selection";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const canvas = (page: Page) => page.getByLabel("Pixel drawing canvas");
const saved = (page: Page) => expect(page.locator(".studio")).toHaveAttribute("data-storage", "saved");

async function cell(page: Page, x: number, y: number) {
  const box = (await canvas(page).boundingBox())!;
  const size = Number(await canvas(page).getAttribute("width"));
  return { x: box.x + (x + .5) * box.width / size, y: box.y + (y + .5) * box.height / size };
}

async function drag(page: Page, from: [number, number], to: [number, number], release = true) {
  const start = await cell(page, ...from);
  const end = await cell(page, ...to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 4 });
  if (release) await page.mouse.up();
}

async function pixels(page: Page, preview = false) {
  return (preview ? page.getByLabel("Composite preview") : canvas(page)).evaluate((node: HTMLCanvasElement) =>
    Array.from(node.getContext("2d")!.getImageData(0, 0, node.width, node.height).data)
      .flatMap((alpha, index) => index % 4 === 3 && alpha ? [(index - 3) / 4] : []));
}

for (const size of sizes) {
  test(`selection bounds and overlapping RGBA placement at ${size} × ${size}`, () => {
    for (const [x, y] of [[0, 0], [0, size - 1], [size - 1, 0], [size - 1, size - 1]]) {
      expect(regionBetween({ x, y }, { x: size - 1 - x, y: size - 1 - y }))
        .toEqual({ x: 0, y: 0, width: size, height: size });
    }
    const source = blank(size);
    const ink = 0x01234580;
    source[0] = ink;
    source[2] = 0xffffffff;
    const origin = { x: 0, y: 0, width: 2, height: 1 };
    const block = copyRegion(source, size, origin);
    const moved = placeBlock(source, size, block, place(size, block, { x: 1, y: -4 }), origin);
    expect(moved.slice(0, 3)).toEqual([0, ink, 0]);
    expect(source.slice(0, 3)).toEqual([ink, 0, 0xffffffff]);
    expect(place(size, block, { x: size, y: size })).toEqual({ ...origin, x: size - 2, y: size - 1 });
  });
}

test("desktop move, clipboard, delete, Escape, PNG and saved draft", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/studio");
  await saved(page);
  await page.getByText("Selection & Move", { exact: true }).click();
  for (const size of [16, 64, 128, 32] as const) {
    await page.getByLabel("Canvas size").selectOption(String(size));
    await button(page, "Selection").click();
    await drag(page, [size - 1, size - 1], [0, 0]);
    await expect(page.locator(".selection-outline")).toHaveCSS("width", (await canvas(page).boundingBox())!.width + "px");
    await expect(button(page, "Undo")).toBeDisabled();
  }
  await button(page, "Pencil").click();
  await drag(page, [2, 2], [2, 2]);
  await button(page, "Selection").click();
  await drag(page, [3, 2], [2, 2]);
  await button(page, "Move").click();
  await drag(page, [2, 2], [3, 2], false);
  await expect.poll(() => pixels(page, true)).toEqual([67]);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect.poll(() => pixels(page)).toEqual([66]);
  await drag(page, [2, 2], [3, 2]);
  await expect.poll(() => pixels(page)).toEqual([67]);
  await button(page, "Copy").click();
  await button(page, "Undo").click();
  await expect.poll(() => pixels(page)).toEqual([66]);
  await button(page, "Redo").click();
  await button(page, "Cut").click();
  await expect.poll(() => pixels(page)).toEqual([]);
  await button(page, "Paste").click();
  await drag(page, [3, 2], [40, 2]);
  await expect.poll(() => pixels(page)).toEqual([94]);
  await page.getByLabel("Export scale").selectOption("1");
  const pendingDownload = page.waitForEvent("download");
  await button(page, "Export PNG").click();
  const download = await pendingDownload;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream!) chunks.push(chunk);
  const encoded = Buffer.concat(chunks).toString("base64");
  expect(await page.evaluate(async (base64) => {
    const blob = await (await fetch("data:image/png;base64," + base64)).blob();
    const image = await createImageBitmap(blob);
    const decoded = new OffscreenCanvas(image.width, image.height);
    const context = decoded.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return [image.width, image.height, context.getImageData(0, 0, image.width, image.height).data.some(Boolean)];
  }, encoded)).toEqual([32, 32, false]);
  await button(page, "Confirm Paste").click();
  await expect.poll(() => pixels(page)).toEqual([94]);
  await button(page, "Undo").click();
  await expect.poll(() => pixels(page)).toEqual([]);
  await button(page, "Undo").click();
  await expect.poll(() => pixels(page)).toEqual([67]);
  await button(page, "Redo").click();
  await button(page, "Redo").click();
  await button(page, "Hide Layer").click();
  await expect(button(page, "Delete")).toBeDisabled();
  await expect(button(page, "Move")).toBeDisabled();
  await button(page, "Show Layer").click();
  await button(page, "Delete").click();
  await expect.poll(() => pixels(page)).toEqual([]);
  await button(page, "Undo").click();
  await button(page, "Deselect").click();
  await expect(page.locator(".selection-outline")).toHaveCount(0);
  await saved(page);
  await page.reload();
  await saved(page);
  await expect.poll(() => pixels(page)).toEqual([94]);
  await page.goto("/#studio");
  await saved(page);
  await expect(page.getByText("Selection & Move", { exact: true })).toHaveCount(0);
  await expect.poll(() => pixels(page)).toEqual([94]);
});

test.describe("touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("select and move with touch through the responsive Draw panel", async ({ page }) => {
    await page.goto("/studio");
    await saved(page);
    await page.getByLabel("Canvas size").selectOption("16");
    await button(page, "Clear").tap();
    const session = await page.context().newCDPSession(page);
    async function touch(from: [number, number], to: [number, number]) {
      await canvas(page).scrollIntoViewIfNeeded();
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [await cell(page, ...from)] });
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [await cell(page, ...to)] });
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    await touch([1, 1], [1, 1]);
    await button(page, "Draw").tap();
    await page.getByText("Selection & Move", { exact: true }).tap();
    await button(page, "Selection").tap();
    await touch([2, 2], [1, 1]);
    await expect(page.locator(".selection-outline")).toBeVisible();
    await button(page, "Move").tap();
    await touch([1, 1], [3, 3]);
    await expect.poll(() => pixels(page)).toEqual([51]);
    await button(page, "Undo").tap();
    await expect.poll(() => pixels(page)).toEqual([17]);
  });
});
