import { expect, test } from "@playwright/test";
import { globalGalaxy, globalMarketsUrl, solanaGalaxy, type GalaxyCoin } from "../app/market/galaxy/data";
import { createCachedFeed } from "../app/market/feed";
import { labelSlot, placePlanets } from "../app/market/galaxy/geometry";
import { direction } from "../app/market/galaxy/draw";
import type { MarketPool } from "../app/market/model";

test("200 weighted planet disks are deterministic, proportional and collision free", () => {
  const coins: GalaxyCoin[] = Array.from({ length: 200 }, (_, i) => ({
    id: i ? `coin-${i}` : "bitcoin", name: "Coin", symbol: "C", cap: 1e12 / ((i + 1) ** 2),
    price: null, change: null,
  }));
  const planets = placePlanets(coins, true);
  const mobile = placePlanets(coins, true, true);
  expect(Math.max(...planets.map(({ x }) => Math.abs(x)))).toBeGreaterThan(350);
  expect(Math.max(...mobile.map(({ y }) => Math.abs(y)))).toBeGreaterThan(210);
  expect(planets).toHaveLength(200);
  expect(planets).toEqual(placePlanets([...coins].reverse(), true));
  expect(planets[0]).toMatchObject({ x: 0, y: 0, coin: coins[0] });
  for (const [i, planet] of planets.entries()) {
    expect((planet.radius / 88) ** 2).toBeCloseTo(planet.coin.cap! / coins[0].cap!, 12);
    for (const next of planets.slice(i + 1)) {
      expect(Math.hypot(planet.x - next.x, planet.y - next.y) + 1e-8).toBeGreaterThanOrEqual(planet.radius + next.radius + 9);
    }
  }
  for (const [i, planet] of mobile.entries()) {
    for (const next of mobile.slice(i + 1)) {
      expect(Math.hypot(planet.x - next.x, planet.y - next.y) + 1e-8).toBeGreaterThanOrEqual(planet.radius + next.radius + 9);
    }
  }
});

test("planet labels find open space without covering other labels or clipping", () => {
  const viewport = { width: 120, height: 110 };
  const first = labelSlot(56, 55, 9, 38, 19, viewport, []);
  expect(first).toEqual({ x: 37, y: 70, width: 38, height: 19 });
  expect(labelSlot(56, 55, 9, 38, 19, viewport, [first!]))
    .toEqual({ x: 71, y: 45.5, width: 38, height: 19 });
  expect(labelSlot(56, 55, 9, 38, 19, viewport, [{ x: 0, y: 0, ...viewport }])).toBeUndefined();
});

test("market normalization preserves unknowns, identities and safe logo URLs", () => {
  const coin = { id: "coin-1", name: "Coin", symbol: "abc", market_cap: 0, fully_diluted_valuation: 999,
    image: "https://example.com/mock.png", current_price: -8, price_change_percentage_24h: Infinity };
  const second = { ...coin, id: "coin-2", market_cap: 100, last_updated: "2026-01-02T03:04:05Z",
    image: "https://coin-images.coingecko.com/coins/images/1/large/bitcoin.png" };
  const result = globalGalaxy([coin, coin, second], 0);
  expect(result.coins).toHaveLength(2);
  expect(result.coins[0]).toMatchObject({ cap: null, price: null, change: null, logo: undefined });
  expect(result.coins[1].logo).toBe(second.image);
  expect(result.coins[1].updatedAt).toBe("2026-01-02T03:04:05.000Z");
  expect(placePlanets(result.coins, true)).toHaveLength(1);
  expect([null, -1, 0, 1].map(direction)).toEqual(["unknown", "down", "flat", "up"]);
  expect(() => globalGalaxy({}, 0)).toThrow();
});

test("Solana galaxy keeps long-tail mints with a single market cap per mint", () => {
  const pool: MarketPool = { address: "pool1", name: "Pool", rank: 1, dex: null, base: {
    address: "mint1", symbol: "SAME", name: "Token", decimals: 9,
  }, quote: null, priceUsd: 1, marketCapUsd: 1000, liquidityUsd: 10, volume24hUsd: null, change24h: 0 };
  const scope = solanaGalaxy({ network: "solana", fetchedAt: "test", pools: [
    pool, { ...pool, address: "pool2", marketCapUsd: 2000 },
    { ...pool, address: "pool3", liquidityUsd: 1_000_000, base: { ...pool.base!, address: "mint2" } },
  ] });
  expect(scope.coins).toHaveLength(1);
  expect(scope.coins[0]).toMatchObject({ id: "mint1", cap: 1000, worldMint: "mint1" });
});

test("one bulk Global request is cached, de-duplicated and served stale after API errors", async () => {
  let calls = 0, time = 0;
  const load = createCachedFeed("fixture-key", globalMarketsUrl, globalGalaxy, async (url) => {
    expect(url).toBe(globalMarketsUrl);
    return ++calls === 1 ? Response.json([{ id: "bitcoin", symbol: "btc", name: "Bitcoin", market_cap: 50 }])
      : new Response(null, { status: 429, headers: { "Retry-After": "120" } });
  }, () => time);
  expect((await Promise.all([load(), load()])).map((feed) => feed.status)).toEqual(["fresh", "fresh"]);
  expect(calls).toBe(1);
  expect((await load()).status).toBe("cached");
  time = 60_000;
  expect((await load()).status).toBe("stale");
  expect((await load()).status).toBe("stale");
  expect(calls).toBe(2);
  time = 900_000;
  expect((await load()).status).toBe("unavailable");
});

for (const width of [1440, 390]) {
  test.describe(`live galaxy at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: width < 500, reducedMotion: "no-preference" });
    test("counts, camera, controls, search, scope and world navigation", async ({ page }, testInfo) => {
      test.skip(process.env.PLAYWRIGHT_LIVE_MARKET !== "1", "Requires a live CoinGecko feed");
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.name));
      await page.goto("/market?scope=galaxy");
      const canvas = page.getByLabel(/^Galaxy map/);
      await expect(canvas).toBeVisible();
      const status = page.getByRole("status").filter({ hasText: "coins loaded" });
      const details = page.getByRole("complementary", { name: "Selected coin" });
      await expect(details.getByRole("heading", { name: "Bitcoin", exact: true })).toBeVisible();
      const overview = page.getByRole("region", { name: "Market Overview", exact: true });
      const top = page.getByRole("region", { name: "Top Cryptos" });
      const alerts = page.getByRole("region", { name: "Market Alerts" });
      const map = page.getByRole("group", { name: "Dashboard market cap tiles" });
      await expect(overview.getByText("Shown market cap")).toBeVisible();
      await expect(alerts.getByText("Snapshot moves of 10% or more over 24h.")).toBeVisible();
      await top.getByRole("button", { name: /^ETH\b/ }).click();
      await expect(details.getByRole("heading", { name: "Ethereum", exact: true })).toBeVisible();
      await expect(map.getByRole("button", { name: /^ETH,/ })).toHaveAttribute("aria-pressed", "true");
      await map.getByRole("button", { name: /^BTC,/ }).click();
      await expect(top.getByRole("button", { name: /^BTC\b/ })).toHaveAttribute("aria-pressed", "true");
      await expect(details.getByRole("heading", { name: "Bitcoin", exact: true })).toBeVisible();
      const limit = page.getByLabel("Coin limit");
      await expect(limit).toHaveValue("10");
      expect(await limit.locator("option").allTextContents()).toEqual(["10", "25", "50"]);
      for (const count of [10, 25, 50]) {
        await limit.selectOption(String(count));
        await expect(status).toHaveText(new RegExp(`^${count} of ${count} coins loaded`));
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await page.getByRole("button", { name: "Zoom in" }).click();
      await page.getByRole("button", { name: "Zoom out" }).click();
      await canvas.press("ArrowRight");
      await page.getByRole("button", { name: "Reset" }).click();
      const rect = (await canvas.boundingBox())!;
      const center = { x: rect.width / 2, y: rect.height / 2 };
      if (width < 500) await canvas.tap({ position: center });
      else await canvas.click({ position: center });
      await expect(details.getByRole("heading", { name: "Bitcoin", exact: true })).toBeVisible();
      await page.getByLabel("Auto Orbit").check();
      await page.getByLabel("Auto Orbit").uncheck();
      await page.getByLabel("Paths", { exact: true }).check();
      await page.getByLabel("Labels").uncheck();
      await page.getByLabel("Labels").check();
      await page.getByLabel("Orbits", { exact: true }).uncheck();
      await page.getByLabel("Orbits", { exact: true }).check();
      await page.getByRole("button", { name: "Fullscreen", exact: true }).click();
      await page.getByRole("button", { name: "Exit fullscreen" }).click();
      await page.getByRole("button", { name: "Reset" }).click();
      if (width < 500) await canvas.evaluate((node) => window.scrollTo(0, window.scrollY + node.getBoundingClientRect().top - 320));
      else await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: testInfo.outputPath(width === 1440 ? "galaxy-desktop.png" : "galaxy-mobile.png") });
      await page.getByRole("searchbox").fill("Solana");
      await page.getByRole("button", { name: "SOL · Solana", exact: true }).click();
      await expect(details.getByRole("link", { name: "Open Wrapped SOL World" })).toHaveAttribute("href", /\/market\/world\/So1/);
      await page.getByRole("button", { name: "Reset" }).click();
      if (width < 500) await canvas.tap({ position: center });
      else await canvas.click({ position: center });
      await expect(details.getByRole("heading", { name: "Bitcoin", exact: true })).toBeVisible();
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(page.getByLabel("Auto Orbit")).toBeDisabled();
      await page.getByRole("link", { name: "Solana Long Tail", exact: true }).click();
      await expect(page).toHaveURL(/scope=solana/);
      await expect(page.getByRole("link", { name: "Solana Long Tail", exact: true })).toHaveAttribute("aria-current", "page");
      await page.getByRole("link", { name: "Solana Treemap", exact: true }).click();
      await expect(page.getByRole("group", { name: "Market cap treemap" })).toBeVisible();
      expect(errors).toEqual([]);
    });
  });
}
