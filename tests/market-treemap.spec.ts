import { expect, test } from "@playwright/test";
import { squarify } from "../app/market/treemap";

const items = (weights: number[]) => weights.map((weight, id) => ({ id: String(id), weight, value: id }));

test("squarified map is proportional, non-overlapping and deterministic", () => {
  const width = 900, height = 600;
  for (const weights of [[60, 18, 12, 7, 3], [30, 30, 30, 30], [1e14, 1e6, 200, 1], [1e308, 1e308, 1e296]]) {
    const input = items(weights);
    const tiles = squarify(input, width, height);
    expect(tiles).toEqual(squarify([...input].reverse(), width, height));
    expect(tiles).toHaveLength(weights.length);
    const scaledTotal = weights.reduce((sum, weight) => sum + weight / weights[0], 0);
    const total = tiles.reduce((sum, tile) => sum + tile.width * tile.height, 0);
    expect(total).toBeCloseTo(width * height, 6);
    for (const [i, tile] of tiles.entries()) {
      const expected = ((tile.weight / weights[0]) / scaledTotal) * width * height;
      const relativeError = Math.abs(tile.width * tile.height / expected - 1);
      expect(relativeError).toBeLessThan(1e-6);
      expect(tile.x).toBeGreaterThanOrEqual(0);
      expect(tile.y).toBeGreaterThanOrEqual(0);
      expect(tile.x + tile.width).toBeLessThanOrEqual(width + 1e-9);
      expect(tile.y + tile.height).toBeLessThanOrEqual(height + 1e-9);
      for (const next of tiles.slice(i + 1)) {
        const overlapX = Math.min(tile.x + tile.width, next.x + next.width) - Math.max(tile.x, next.x);
        const overlapY = Math.min(tile.y + tile.height, next.y + next.height) - Math.max(tile.y, next.y);
        expect(Math.min(overlapX, overlapY)).toBeLessThanOrEqual(1e-9);
      }
    }
  }
});

test("invalid dimensions and weights never enter the weighted layout", () => {
  expect(squarify(items([0, -5, NaN, Infinity, 2]), 900, 600).map(({ weight }) => weight)).toEqual([2]);
  expect(squarify(items([1, 5]), 0, 600)).toEqual([]);
  expect(squarify(items([1, 5]), Infinity, 600)).toEqual([]);
  expect(squarify([], 900, 600)).toEqual([]);
});

for (const width of [1440, 768, 390, 320]) {
  test.describe(`live market at ${width}px`, () => {
    test.use({ viewport: { width, height: width < 800 ? 900 : 1080 }, hasTouch: width < 800 });
    test("shows weighted geometry and keeps small pools accessible", async ({ page }, testInfo) => {
      test.skip(process.env.PLAYWRIGHT_LIVE_MARKET !== "1", "Requires a live CoinGecko market feed");
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.name));
      await page.goto("/market?scope=treemap");
      const map = page.getByRole("group", { name: "Market cap treemap" });
      await expect(map).toBeVisible();
      await expect(page.locator("time")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

      const largest = map.getByRole("button").first();
      const bounds = (await largest.boundingBox())!;
      expect(bounds.width * bounds.height).toBeGreaterThan(100);
      if (width < 800) await largest.tap();
      else {
        await largest.hover();
        await expect(largest).toHaveAttribute("title", /cap /);
        await largest.click();
      }
      await expect(largest).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("region", { name: "Selected pool" }).getByText("Base token market cap")).toBeVisible();
      await expect(page.getByRole("link", { name: "Open base token world" })).toBeVisible();
      if (width === 1440 || width === 390) {
        await map.evaluate((node) => window.scrollTo(0, window.scrollY + node.getBoundingClientRect().top - 245));
        await page.screenshot({ path: testInfo.outputPath(width === 1440 ? "market-desktop.png" : "market-mobile.png") });
      }
      if (width === 1440) {
        const download = page.waitForEvent("download");
        await page.getByRole("button", { name: "Export map artwork PNG" }).click();
        expect((await download).suggestedFilename()).toBe("pixbit-market-world.png");
      }

      const directory = page.getByRole("region", { name: "Weighted pool directory" });
      const pool = directory.getByRole("button").last();
      if (width < 800) await pool.tap();
      else await pool.click();
      await expect(pool).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("combobox", { name: "Pool scope" }).selectOption("long-tail");
      for (const listing of await page.locator("main ul").filter({ has: page.getByRole("button") }).getByRole("button").all()) {
        await expect(listing).toContainText("Long tail");
      }
      await page.getByRole("searchbox").fill("no-pool-match-56844");
      await expect(page.getByText("No pools match the current search and filters.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Export map artwork PNG" })).toBeDisabled();
      expect(errors).toEqual([]);
    });
  });
}
