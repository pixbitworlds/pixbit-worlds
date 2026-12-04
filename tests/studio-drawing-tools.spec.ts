import { expect, test, type Page } from "@playwright/test";
import { drawShape, strokeLine } from "../app/studio/drawing-tools";
import { blank, sizes } from "../app/studio/pixel-data";

const ink = 0xf7931aff;
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const canvas = (page: Page) => page.getByLabel("Pixel drawing canvas");
const saved = (page: Page) => expect(page.locator(".studio")).toHaveAttribute("data-storage", "saved");

for (const size of sizes) {
  test(`mirrors and clips even brushes at ${size} × ${size}`, () => {
    const point = { x: size - 1, y: size - 1 };
    for (const [mode, count] of [["off", 1], ["horizontal", 2], ["vertical", 2], ["both", 4]] as const) {
      const pixels = blank(size);
      strokeLine(pixels, size, point, point, ink, 2, mode);
      expect(pixels.filter(Boolean)).toHaveLength(count);
      expect(pixels[0]).toBe(mode === "both" ? ink : 0);
      expect(pixels[size - 1]).toBe(mode === "both" || mode === "vertical" ? ink : 0);
      expect(pixels[size * (size - 1)]).toBe(mode === "both" || mode === "horizontal" ? ink : 0);
      strokeLine(pixels, size, point, point, 0, 2, mode);
      expect(pixels.every((pixel) => !pixel)).toBe(true);
    }
  });
}

test("all shape outlines support reverse drags and single-pixel bounds", () => {
  const from = { x: 10, y: 10 }, to = { x: 2, y: 2 };
  for (const shape of ["Line", "Rectangle", "Circle"] as const) {
    const one = blank(16);
    drawShape(one, 16, shape, from, from, ink, 1);
    expect(one.filter(Boolean)).toHaveLength(1);
    const outline = blank(16);
    drawShape(outline, 16, shape, from, to, ink, 1);
    if (shape === "Line") expect(outline.filter(Boolean)).toHaveLength(9);
    else expect(outline[6 * 16 + 6]).toBe(0);
    if (shape === "Rectangle") expect(outline.filter(Boolean)).toHaveLength(32);
    if (shape === "Circle") {
      for (const [x, y] of [[6, 2], [6, 10], [2, 6], [10, 6]]) expect(outline[y * 16 + x]).toBe(ink);
    }
  }
});

async function pixels(page: Page, preview = false) {
  return (preview ? page.getByLabel("Composite preview") : canvas(page)).evaluate((node: HTMLCanvasElement) =>
    Array.from(node.getContext("2d")!.getImageData(0, 0, node.width, node.height).data)
      .flatMap((byte, index) => index % 4 === 3 && byte > 0 ? [(index - 3) / 4] : []));
}

async function drag(page: Page, from: [number, number], to: [number, number], release = true) {
  const box = (await canvas(page).boundingBox())!;
  const n = Number(await canvas(page).getAttribute("width"));
  await page.mouse.move(box.x + (from[0] + .5) * box.width / n, box.y + (from[1] + .5) * box.height / n);
  await page.mouse.down();
  await page.mouse.move(box.x + (to[0] + .5) * box.width / n, box.y + (to[1] + .5) * box.height / n, { steps: 5 });
  if (release) await page.mouse.up();
}

test("Studio Pro mirror guides, Pencil, Eraser and one-step history", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/studio");
  await saved(page);
  await page.getByLabel("Canvas size").selectOption("32");
  await button(page, "Add Layer").click();
  for (const [mode, expected] of [
    ["off", [98]], ["horizontal", [98, 125]], ["vertical", [98, 898]], ["both", [98, 125, 898, 925]],
  ] as const) {
    await page.getByLabel("Mirror Drawing").selectOption(mode);
    await expect(page.locator(".mirror-guide")).toHaveCount(mode === "both" ? 2 : Number(mode !== "off"));
    await drag(page, [2, 3], [2, 3]);
    await expect.poll(() => pixels(page)).toEqual(expected);
    await button(page, "Undo").click();
    await expect.poll(() => pixels(page)).toEqual([]);
  }
  await drag(page, [2, 3], [3, 3]);
  await button(page, "Eraser").click();
  await drag(page, [2, 3], [3, 3]);
  await expect.poll(() => pixels(page)).toEqual([]);
  await button(page, "Undo").click();
  await expect.poll(async () => (await pixels(page)).length).toBe(8);
  await button(page, "Redo").click();
  await expect.poll(() => pixels(page)).toEqual([]);
  await button(page, "Hide Layer").click();
  await button(page, "Pencil").click();
  await drag(page, [2, 3], [3, 3]);
  await button(page, "Show Layer").click();
  await expect.poll(() => pixels(page)).toEqual([]);
});

test("shapes preview, cancel, commit once and survive reload and responsive panels", async ({ page }, info) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/studio");
  await saved(page);
  await page.getByLabel("Canvas size").selectOption("32");
  await button(page, "Line").click();
  await drag(page, [2, 2], [12, 12], false);
  await expect.poll(async () => (await pixels(page, true)).length).toBe(11);
  await expect(button(page, "Undo")).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect.poll(() => pixels(page)).toEqual([]);
  await expect(button(page, "Undo")).toBeDisabled();

  await canvas(page).press("Space");
  await canvas(page).press("ArrowRight");
  await canvas(page).press("ArrowRight");
  await canvas(page).press("Enter");
  await expect.poll(() => pixels(page)).toEqual([0, 1, 2]);
  await button(page, "Undo").click();
  await expect.poll(() => pixels(page)).toEqual([]);
  await button(page, "Redo").click();
  await expect.poll(() => pixels(page)).toEqual([0, 1, 2]);
  await button(page, "Rectangle").click();
  await drag(page, [3, 4], [15, 12]);
  await button(page, "Mint").click();
  await button(page, "Circle").click();
  await drag(page, [17, 14], [29, 26]);
  await button(page, "Pencil").click();
  await page.getByLabel("Mirror Drawing").selectOption("both");
  await saved(page);
  const original = await pixels(page);
  expect(original.length).toBeGreaterThan(55);
  await expect.poll(() => pixels(page, true)).toEqual(original);
  await page.screenshot({ path: info.outputPath("desktop.png") });
  await page.reload();
  await saved(page);
  await expect.poll(() => pixels(page)).toEqual(original);
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, "Draw").click();
  await expect(button(page, "Circle")).toBeVisible();
  await page.screenshot({ path: info.outputPath("mobile.png"), fullPage: true });
  await page.goto("/#studio");
  await saved(page);
  await expect(button(page, "Circle")).toHaveCount(0);
  await expect(page.getByLabel("Mirror Drawing")).toHaveCount(0);
  await expect.poll(() => pixels(page)).toEqual(original);
});
