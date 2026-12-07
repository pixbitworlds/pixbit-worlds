import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { worldTemplate } from "../app/market/world/world-template";

const sol = "So11111111111111111111111111111111111111112";
const usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const world = (mint: string) => `/market/world/${mint}`;

test("world artwork is deterministic and uses mint and available market signals", () => {
  const art = worldTemplate(sol, 10_000, 100);
  expect(art).toEqual(worldTemplate(sol, 10_000, 100));
  expect(art[16]).not.toEqual(worldTemplate(usdc, 10_000, 100)[16]);
  expect(art[16]).not.toEqual(worldTemplate(sol, 1_000_000, 100)[16]);
  for (const size of [16, 32, 64, 128] as const) {
    expect(art[size]).toHaveLength(size * size);
    expect(art[size][0]).toBe(art[16][0]);
  }
});

test("guest world edits and PNG stay separate from other mints and Studio", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const ready = () => expect(page.locator(".studio")).toHaveAttribute("data-storage", "saved");
  const canvas = page.getByLabel("Pixel drawing canvas");
  const pixels = () => canvas.evaluate((node: HTMLCanvasElement) =>
    Array.from(node.getContext("2d")!.getImageData(0, 0, node.width, node.height).data));
  await page.goto("/studio");
  await ready();
  const originalStudio = await pixels();
  await page.goto(world(sol));
  await ready();
  await expect(page.getByText(sol, { exact: true })).toBeVisible();
  const attribution = page.getByRole("link", { name: "GeckoTerminal", exact: true });
  await expect(attribution).toBeVisible();
  await expect(attribution).toHaveAttribute("href", "https://www.geckoterminal.com");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const template = await pixels();
  await canvas.click({ position: { x: 4, y: 4 } });
  await expect.poll(pixels).not.toEqual(template);
  const edited = await pixels();
  await ready();
  await page.reload();
  await ready();
  expect(await pixels()).toEqual(edited);
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export PNG", exact: true }).click();
  const png = await readFile((await (await pending).path())!);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1024, 1024]);

  await page.goto(world(usdc));
  await ready();
  expect(await pixels()).not.toEqual(edited);
  await page.goto("/studio");
  await ready();
  expect(await pixels()).toEqual(originalStudio);
  const response = await page.goto(world("SOL"));
  expect(response?.status()).toBe(404);
});
