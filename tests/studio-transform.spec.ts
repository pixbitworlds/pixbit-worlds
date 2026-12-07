import { expect, test, type Page } from "@playwright/test";
import { blank, sizes } from "../app/studio/pixel-data";
import { transformRegion, type Transform } from "../app/studio/transform";

const rgba = 0x20408080;
const second = 0x4080c0ff;
const operations: Transform[] = ["flipHorizontal", "flipVertical", "left", "right", "half"];

for (const size of sizes) {
  test(`five lossless transforms at ${size} × ${size}`, () => {
    const pixels = blank(size);
    pixels[1] = rgba;
    pixels[size * 2 + 3] = second;
    const region = { x: 0, y: 0, width: size, height: size };
    const apply = (operation: Transform, source = pixels) => {
      const result = transformRegion(source, size, region, operation);
      if (!result.ok) throw Error(result.reason);
      return result.pixels;
    };
    const locations = [size - 2, (size - 1) * size + 1, (size - 2) * size, size * 2 - 1, size * size - 2];
    for (const [index, operation] of operations.entries()) {
      const transformed = apply(operation);
      expect(transformed[locations[index]]).toBe(rgba);
      expect(transformed.filter(Boolean).sort()).toEqual([rgba, second].sort());
    }
    for (const flip of ["flipHorizontal", "flipVertical"] as const) expect(apply(flip, apply(flip))).toEqual(pixels);
    const twice = apply("right", apply("right"));
    expect(twice).toEqual(apply("half"));
    expect(apply("right", apply("right", twice))).toEqual(pixels);
  });
}

test("rectangular overlap, exact alpha, transparent destination, collision and bounds", () => {
  const pixels = blank(16);
  const origin = { x: 2, y: 2, width: 3, height: 2 };
  pixels[34] = rgba;
  pixels[52] = second;
  const rotated = transformRegion(pixels, 16, origin, "right");
  expect(rotated.ok).toBe(true);
  if (!rotated.ok) return;
  expect(rotated.destination).toEqual({ ...origin, width: 2, height: 3 });
  expect(rotated.pixels[35]).toBe(rgba);
  expect(rotated.pixels[66]).toBe(second);
  expect(rotated.pixels[52]).toBe(0);
  expect(transformRegion(rotated.pixels, 16, rotated.destination, "left")).toEqual({ ok: true, destination: origin, pixels });
  pixels[67] = second;
  expect(transformRegion(pixels, 16, origin, "right")).toMatchObject({ ok: false, reason: /outside/ });
  expect(pixels[67]).toBe(second);
  expect(transformRegion(pixels, 16, { ...origin, y: 14 }, "right")).toMatchObject({ ok: false, reason: /does not fit/ });
  expect(transformRegion(pixels, 16, { ...origin, width: 2 }, "half")).toMatchObject({ ok: true });
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const canvas = (page: Page) => page.getByLabel("Pixel drawing canvas");
const saved = (page: Page) => expect(page.locator(".studio")).toHaveAttribute("data-storage", "saved");
async function cell(page: Page, x: number, y: number) {
  const box = (await canvas(page).boundingBox())!;
  const size = Number(await canvas(page).getAttribute("width"));
  return { x: box.x + (x + .5) * box.width / size, y: box.y + (y + .5) * box.height / size };
}
async function draw(page: Page, x: number, y: number, endX = x, endY = y, release = true) {
  await canvas(page).scrollIntoViewIfNeeded();
  const start = await cell(page, x, y), end = await cell(page, endX, endY);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y);
  if (release) await page.mouse.up();
}
async function pixels(page: Page, preview = false) {
  return (preview ? page.getByLabel("Composite preview") : canvas(page)).evaluate((c: HTMLCanvasElement) =>
    Array.from(c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data));
}
const indices = (data: number[]) => data.flatMap((v, i) => v && i % 4 === 3 ? [(i - 3) / 4] : []);
const check = (page: Page, expected: number[]) => expect.poll(async () => indices(await pixels(page))).toEqual(expected);

test("Pro transform scope, collision, gestures, history, PNG and saved composite", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/studio");
  await saved(page);
  await page.getByLabel("Canvas size").selectOption("32");
  await page.getByText("Transform", { exact: true }).click();
  await expect(page.getByText("Scope: Active layer", { exact: true })).toBeVisible();
  await button(page, "Flip Horizontal").click();
  await expect(button(page, "Undo")).toBeDisabled();
  await draw(page, 10, 10);
  await button(page, "Add Layer").click();
  await draw(page, 2, 2);
  await draw(page, 4, 3);
  await button(page, "Flip Horizontal").click();
  await check(page, [93, 123, 330]);
  await button(page, "Undo").click();
  await check(page, [66, 100, 330]);
  await button(page, "Redo").click();
  await check(page, [93, 123, 330]);
  await button(page, "Undo").click();
  await page.getByText("Selection & Move", { exact: true }).click();
  await button(page, "Selection").click();
  await draw(page, 2, 2, 4, 3);
  await expect(page.getByText("Scope: Selection", { exact: true })).toBeVisible();
  await button(page, "Move").click();
  await draw(page, 2, 2, 3, 2, false);
  await expect(button(page, "Rotate Right")).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await button(page, "Copy").click();
  await button(page, "Paste").click();
  await expect(button(page, "Rotate Right")).toBeDisabled();
  await button(page, "Cancel Paste").click();
  await button(page, "Hide Layer").click();
  await expect(button(page, "Rotate Right")).toBeDisabled();
  await button(page, "Show Layer").click();
  await button(page, "Rotate Right").click();
  await check(page, [67, 130, 330]);
  await expect(page.locator(".selection-outline")).toHaveAttribute("style", /width: 6.25%; height: 9.375%/);
  await expect.poll(() => pixels(page, true)).toEqual(await pixels(page));
  await button(page, "Undo").click();
  await check(page, [66, 100, 330]);
  await button(page, "Redo").click();
  await check(page, [67, 130, 330]);
  await button(page, "Rotate Left").click();
  await check(page, [66, 100, 330]);
  await button(page, "Pencil").click();
  await draw(page, 3, 4);
  await button(page, "Selection").click();
  await draw(page, 2, 2, 4, 3);
  await button(page, "Rotate Right").click();
  await expect(page.getByRole("status")).toContainText("outside the selection");
  await check(page, [66, 100, 131, 330]);
  await draw(page, 2, 30, 4, 31);
  await button(page, "Rotate Right").click();
  await expect(page.getByRole("status")).toContainText("does not fit");
  await button(page, "Add Layer").click();
  await button(page, "Pencil").click();
  await draw(page, 1, 1);
  await button(page, "Hide Layer").click();
  await page.getByLabel("Mirror Drawing").selectOption("both");
  await page.getByLabel("Export scale").selectOption("1");
  const downloadPromise = page.waitForEvent("download");
  await button(page, "Export PNG").click();
  const stream = await (await downloadPromise).createReadStream();
  const chunks = [];
  for await (const chunk of stream!) chunks.push(chunk);
  const encoded = Buffer.concat(chunks).toString("base64");
  const exported = await page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch("data:image/png;base64," + data)).blob());
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data);
  }, encoded);
  expect(exported).toEqual(await pixels(page));
  expect(exported).toEqual(await pixels(page, true));
  await saved(page);
  await page.reload();
  await saved(page);
  expect(await pixels(page)).toEqual(exported);
  await page.goto("/#studio");
  await saved(page);
  await expect(page.getByText("Transform", { exact: true })).toHaveCount(0);
  expect(await pixels(page)).toEqual(exported);
});

for (const [width, height] of [[320, 844], [390, 844], [1280, 600], [1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) {
  test(`Transform panel fits ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/studio");
    await saved(page);
    if (await button(page, "Draw").isVisible()) await button(page, "Draw").click();
    await page.getByText("Transform", { exact: true }).click();
    await expect(button(page, "Rotate 180°")).toBeVisible();
    const box = (await canvas(page).boundingBox())!;
    expect(box.width).toBe(box.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (width > 730) {
      const toolbar = (await page.locator(".studio-top").boundingBox())!;
      const status = (await page.locator(".studio-bottom").boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height - 1);
      expect(box.y + box.height).toBeLessThanOrEqual(status.y + 1);
      expect(status.y + status.height).toBeLessThanOrEqual(height + 1);
    }
  });
}

test.describe("mobile touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("all transform buttons accept touch in an anonymous session", async ({ page }) => {
    await page.goto("/studio");
    await saved(page);
    await page.getByLabel("Canvas size").selectOption("32");
    const position = await cell(page, 2, 3);
    await page.touchscreen.tap(position.x, position.y);
    await check(page, [98]);
    await button(page, "Draw").tap();
    await page.getByText("Transform", { exact: true }).tap();
    for (const [label, index] of [
      ["Flip Horizontal", 125], ["Flip Vertical", 925], ["Rotate Left", 92], ["Rotate Right", 925], ["Rotate 180°", 98],
    ] as const) {
      await button(page, label).tap();
      await check(page, [index]);
    }
    await saved(page);
    await page.getByLabel("Export scale").selectOption("1");
    const pending = page.waitForEvent("download");
    await button(page, "Export PNG").tap();
    expect((await pending).suggestedFilename()).toBe("pixbit-32x32.png");
  });
});
