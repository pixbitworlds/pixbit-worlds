import { expect, test } from "@playwright/test";
import { createMarketFeed, trendingUrl } from "../app/market/feed";
import { direction } from "../app/market/galaxy/draw";
import { marketWorld } from "../app/market/model";
import { formatChange, isLongTail, marketTiles, tileTone } from "../app/market/pixel-art";

const poolAddress = "11111111111111111111111111111111";
const tokenAddress = "So11111111111111111111111111111111111111112";
const fixture = {
  data: [{
    type: "pool",
    attributes: { address: poolAddress, name: "Test pool", reserve_in_usd: "1200.25", base_token_price_usd: "0.0000025",
      market_cap_usd: "250000", fdv_usd: "99999999",
      volume_usd: { h24: 0 }, price_change_percentage: { h24: "-2.5" } },
    relationships: { base_token: { data: { id: "base" } }, dex: { data: { id: "dex" } } },
  }],
  included: [
    { id: "base", type: "token", attributes: { address: tokenAddress, name: "Wrapped SOL", symbol: "SOL", decimals: 9 } },
    { id: "dex", type: "dex", attributes: { name: "Test DEX" } },
  ],
};

test("market model normalizes pool and token metadata and rejects malformed data", () => {
  const world = marketWorld({ ...fixture, data: [...fixture.data, ...fixture.data] }, 0);
  expect(world.pools).toEqual([{
    address: poolAddress, name: "Test pool", rank: 1, dex: "Test DEX", liquidityUsd: 1200.25,
    volume24hUsd: 0, change24h: -2.5, quote: null, priceUsd: 0.0000025, marketCapUsd: 250000,
    base: { address: tokenAddress, name: "Wrapped SOL", symbol: "SOL", decimals: 9 },
  }]);
  expect(() => marketWorld({ data: [{ type: "pool", attributes: { address: "https://example.com" } }] }, 0)).toThrow();
  expect(() => marketWorld(null, 0)).toThrow();
});

test("market encoding preserves price direction, unknowns and the liquidity definition", () => {
  expect([null, -1, 0, 1].map(tileTone)).toEqual(["unknown", "down", "flat", "up"]);
  expect([null, NaN, Infinity, -Infinity].map(tileTone)).toEqual(["unknown", "unknown", "unknown", "unknown"]);
  expect([null, NaN, Infinity, -Infinity].map(direction)).toEqual(["unknown", "unknown", "unknown", "unknown"]);
  expect(tileTone(0)).toBe("flat");
  expect(tileTone(-0)).toBe("flat");
  expect(direction(0)).toBe("flat");
  expect(direction(-0)).toBe("flat");
  expect(formatChange(null)).toBe("Unavailable");
  expect(formatChange(NaN)).toBe("Unavailable");
  expect(formatChange(Infinity)).toBe("Unavailable");
  expect(formatChange(0)).toBe("0%");
  expect(formatChange(-0)).toBe("0%");
  expect(formatChange(0.004)).toBe("<0.01%");
  expect(formatChange(-0.004)).toBe(">-0.01%");
  expect(tileTone(0.004)).toBe("up");
  expect(direction(0.004)).toBe("up");
  expect(tileTone(-0.004)).toBe("down");
  expect(direction(-0.004)).toBe("down");
  expect(formatChange(0.01)).toBe("+0.01%");
  expect(formatChange(-0.01)).toBe("-0.01%");
  const [pool] = marketWorld(fixture, 0).pools;
  expect([null, 0, 999_999, 1_000_000].map((liquidityUsd) => isLongTail({ ...pool, liquidityUsd })))
    .toEqual([false, true, true, false]);
});

test("missing and invalid market cap stay unavailable even when FDV is present", () => {
  const [pool] = fixture.data;
  for (const market_cap_usd of [undefined, null, 0, "0", -1, "", "NaN", "0xff", "Infinity", {}, false]) {
    const [result] = marketWorld({ ...fixture, data: [{ ...pool, attributes: { ...pool.attributes, market_cap_usd } }] }, 0).pools;
    expect(result.marketCapUsd).toBeNull();
    expect(marketTiles([result])).toEqual([]);
  }
  const [valid] = marketWorld(fixture, 0).pools;
  const duplicated = { ...valid, address: tokenAddress, rank: 2 };
  expect(marketTiles([duplicated, valid]).map(({ id, weight, value }) => [id, weight, value.address]))
    .toEqual([[tokenAddress, 250000, poolAddress]]);
});

test("a valid empty upstream snapshot stays empty", async () => {
  const feed = createMarketFeed("test-key", async () => Response.json({ data: [] }), () => 1);
  expect(await feed()).toEqual({ status: "fresh", world: { network: "solana", fetchedAt: new Date(1).toISOString(), pools: [] } });
});

test("concurrent feed requests share one upstream call and serve the same cached snapshot", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async (url, init) => {
    calls++;
    expect(url).toBe(trendingUrl);
    expect(new Headers(init?.headers).get("x-cg-pro-api-key")).toBe("test-key");
    expect(init?.redirect).toBe("error");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    return Response.json(fixture);
  };
  const feed = createMarketFeed("test-key", fetcher, () => 1);
  const results = await Promise.all([feed(), feed(), feed()]);
  expect(results.map((result) => result.status)).toEqual(["fresh", "fresh", "fresh"]);
  expect(await feed()).toEqual({ ...results[0], status: "cached" });
  expect(calls).toBe(1);
});

test("rate-limit cooldown and stale expiry bound upstream retries", async () => {
  let time = 0;
  let calls = 0;
  const feed = createMarketFeed("test-key", async () => ++calls === 1 ? Response.json(fixture)
    : new Response(null, { status: 429, headers: { "Retry-After": "120" } }), () => time);
  expect((await feed()).status).toBe("fresh");
  time = 60_000;
  expect((await feed()).status).toBe("stale");
  time = 179_999;
  expect((await feed()).status).toBe("stale");
  expect(calls).toBe(2);
  time = 180_000;
  expect((await feed()).status).toBe("stale");
  expect(calls).toBe(3);
  time = 900_000;
  expect(await feed()).toEqual({ status: "unavailable" });
});

test("missing credentials and timeout do not leak upstream errors", async () => {
  let calls = 0;
  const fail: typeof fetch = async () => { calls++; throw new DOMException("test", "TimeoutError"); };
  expect(await createMarketFeed(undefined, fail)()).toEqual({ status: "unconfigured" });
  expect(calls).toBe(0);
  const feed = createMarketFeed("test-key", fail);
  expect(await feed()).toEqual({ status: "unavailable" });
  expect(await feed()).toEqual({ status: "unavailable" });
  expect(calls).toBe(1);
});

test("market world is reachable from home with attribution and no mobile overflow", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 691 });
  await page.goto("/");
  await page.getByRole("link", { name: "Explore Market World" }).click();
  await expect(page.getByRole("heading", { name: "Pixel Market" })).toBeVisible();
  await expect(page.getByRole("link", { name: "CoinGecko API", exact: true })).toHaveAttribute("href", "https://www.coingecko.com/en/api/");
  for (const path of ["/market?scope=solana", "/market?scope=treemap", "/market/world/So11111111111111111111111111111111111111112"]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: "GeckoTerminal", exact: true })).toHaveAttribute("href", "https://www.geckoterminal.com");
  }
  await page.goto("/market");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("basic Studio and Studio Pro mobile portrait layouts keep controls ordered without overflow", async ({ page }) => {
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 760 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    const basicStage = await page.getByLabel("Pixel drawing canvas").boundingBox();
    const basicTool = await page.getByRole("button", { name: "Pencil" }).boundingBox();
    const basicUndo = await page.getByRole("button", { name: "Undo" }).boundingBox();
    const basicPalette = await page.getByRole("group", { name: "Color palette" }).boundingBox();
    expect(basicStage && basicTool && basicUndo && basicPalette).toBeTruthy();
    expect(basicStage!.y + basicStage!.height).toBeLessThanOrEqual(basicTool!.y + 1);
    expect(basicTool!.y + basicTool!.height).toBeLessThanOrEqual(basicUndo!.y + 1);
    expect(basicUndo!.y + basicUndo!.height).toBeLessThanOrEqual(basicPalette!.y + 1);

    await page.goto("/studio");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    const proStage = await page.getByLabel("Pixel drawing canvas").boundingBox();
    const proTool = await page.getByRole("button", { name: "Eyedropper" }).boundingBox();
    const proUndo = await page.getByRole("button", { name: "Undo" }).boundingBox();
    const proPalette = await page.getByRole("group", { name: "Color palette" }).boundingBox();
    const proPanels = await page.getByRole("group", { name: "Studio panels" }).boundingBox();
    const proExport = await page.getByRole("button", { name: "Export PNG" }).boundingBox();
    expect(proStage && proTool && proUndo && proPalette && proPanels && proExport).toBeTruthy();
    expect(proTool!.height).toBeGreaterThanOrEqual(44);
    expect(proStage!.y + proStage!.height).toBeLessThanOrEqual(proTool!.y + 1);
    expect(proTool!.y + proTool!.height).toBeLessThanOrEqual(proUndo!.y + 1);
    expect(proUndo!.y + proUndo!.height).toBeLessThanOrEqual(proPalette!.y + 1);
    expect(proPalette!.y + proPalette!.height).toBeLessThanOrEqual(proPanels!.y + 1);
    expect(proPanels!.y + proPanels!.height).toBeLessThanOrEqual(proExport!.y + 1);

    await page.getByRole("button", { name: "Draw", exact: true }).click();
    const shapes = await page.getByRole("group", { name: "Shape tools" }).boundingBox();
    const exportAfterDraw = await page.getByRole("button", { name: "Export PNG" }).boundingBox();
    expect(shapes && exportAfterDraw).toBeTruthy();
    expect(shapes!.y + shapes!.height).toBeLessThanOrEqual(exportAfterDraw!.y + 1);
  }

  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/studio");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/studio");
  const desktopExport = await page.getByRole("button", { name: "Export PNG" }).boundingBox();
  const desktopStage = await page.getByLabel("Pixel drawing canvas").boundingBox();
  expect(desktopExport && desktopStage).toBeTruthy();
  expect(desktopExport!.y).toBeLessThan(desktopStage!.y);
});

test("market views and token world fit mobile and tablet viewports without overflow", async ({ page }) => {
  for (const width of [360, 390, 412, 768]) {
    await page.setViewportSize({ width, height: 760 });
    for (const path of ["/market", "/market?scope=galaxy", "/market?scope=treemap", `/market/world/${tokenAddress}`]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto(`/market/world/${tokenAddress}`);
  const copyButton = page.getByRole("button", { name: "Copy address" });
  await copyButton.click();
  await expect(page.getByText(/Copied|Copy unavailable/)).toBeVisible();
});
