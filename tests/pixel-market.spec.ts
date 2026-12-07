import { expect, test } from "@playwright/test";
import { globalGalaxy } from "../app/market/galaxy/data";
import { globalSummary } from "../app/market/global-summary";

for (const viewport of [{ width: 360, height: 687 }, { width: 763, height: 247 }]) {
  test.describe(`Pixel Market mobile header at ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test("scroll hides the whole header without a gap and keeps menu and keyboard focus visible", async ({ page }) => {
      test.skip(process.env.PLAYWRIGHT_LIVE_MARKET !== "1", "Requires a live CoinGecko feed");
      await page.goto("/market");
      const header = page.locator(".site-header");
      const menu = header.locator(".mobile-menu");
      const move = (y: number) => page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
      const bottom = () => header.evaluate((node) => node.getBoundingClientRect().bottom);
      await expect.poll(bottom).toBeGreaterThan(0);

      await page.getByRole("combobox", { name: "Coin limit" }).selectOption("50");
      await expect(page.getByRole("group", { name: "Pixel Market cards" }).getByRole("button")).toHaveCount(50);
      await move(350);
      await expect.poll(bottom).toBeLessThanOrEqual(0);
      await move(346);
      await expect.poll(bottom).toBeLessThanOrEqual(0);
      await move(310);
      await expect.poll(bottom).toBeGreaterThan(0);

      await menu.locator("summary").tap();
      await expect(menu).toHaveAttribute("open", "");
      await move(500);
      await expect.poll(bottom).toBeGreaterThan(0);
      await menu.locator("summary").tap();
      await expect(menu).not.toHaveAttribute("open", "");

      await page.keyboard.press("Tab");
      await header.locator(".header-action").focus();
      await expect(header.locator(":focus-visible")).toHaveCount(1);
      await move(660);
      await expect.poll(bottom).toBeGreaterThan(0);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await move(750);
      await expect.poll(bottom).toBeLessThanOrEqual(0);
      await move(0);
      await expect.poll(bottom).toBeGreaterThan(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
    });
  });
}

test("mouse desktop keeps its two aligned card sections at narrow and wide viewports", async ({ page }) => {
  test.skip(process.env.PLAYWRIGHT_LIVE_MARKET !== "1", "Requires a live CoinGecko feed");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/market");
  const limit = page.getByRole("combobox", { name: "Coin limit" });
  const wall = page.getByRole("group", { name: "Pixel Market cards" });
  for (const width of [980, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const count of [20, 30, 50]) {
      await limit.selectOption(String(count));
      await expect(wall.getByRole("button")).toHaveCount(count);
      const layout = await wall.evaluate((node) => {
        const featured = node.querySelector('[aria-label="Featured coins"]')!;
        const ranked = node.querySelector("[data-market-ranked]")!;
        const left = featured.getBoundingClientRect();
        const right = ranked.getBoundingClientRect();
        const featureCards = [...featured.querySelectorAll("button")];
        const space = featureCards.reduce((sum, card) => sum + card.getBoundingClientRect().height, 0);
        const heights = featureCards.map((card) => card.getBoundingClientRect().height / space);
        const widths = [...ranked.querySelectorAll("button")].slice(0, 3).map((card) => Math.round(card.getBoundingClientRect().width));
        return { leftShare: left.width / (left.width + right.width), aligned: Math.abs(left.top - right.top) < 1 && Math.abs(left.bottom - right.bottom) < 1,
          heights, widths, scrolls: ranked.scrollHeight > ranked.clientHeight };
      });
      expect(layout.leftShare).toBeCloseTo(.39, 2);
      expect(layout.aligned).toBe(true);
      for (const [index, share] of [.5, .3, .2].entries()) expect(layout.heights[index]).toBeCloseTo(share, 2);
      expect(layout.widths[0]).toBeGreaterThan(layout.widths[1]);
      expect(Math.abs(layout.widths[1] - layout.widths[2])).toBeLessThanOrEqual(1);
      expect(layout.scrolls).toBe(count > 20);
    }
  }
});

test("global market totals remain separate and missing fields stay unavailable", () => {
  expect(globalSummary({ data: { total_market_cap: { usd: 500 }, total_volume: { eur: 300 }, active_cryptocurrencies: 39 } }, 0))
    .toEqual({ marketCap: 500, volume24h: null, coinCount: 39, fetchedAt: "1970-01-01T00:00:00.000Z", updatedAt: null });
  expect(() => globalSummary({ data: { total_market_cap: { usd: -500 }, active_cryptocurrencies: 1.5 } }, 0)).toThrow();
  expect(globalSummary({ data: { active_cryptocurrencies: 39, updated_at: 1_800_000_000 } }, 0).updatedAt)
    .toBe(new Date(1_800_000_000_000).toISOString());
});

test("mobile refresh pauses while hidden and keeps real data through 429 and server errors", async ({ page }) => {
  test.skip(process.env.PLAYWRIGHT_LIVE_MARKET !== "1", "Requires a live CoinGecko feed");
  await page.setViewportSize({ width: 390, height: 850 });
  await page.clock.install();
  let requests = 0;
  let failure = 429;
  await page.route("**/api/pixel-market", async (route) => {
    requests++;
    if (failure) await route.fulfill({ status: failure });
    else await route.continue();
  });
  await page.goto("/market");
  const limit = page.getByRole("combobox", { name: "Coin limit" });
  await limit.selectOption("30");
  const cards = page.getByRole("group", { name: "Pixel Market cards" }).getByRole("button");
  const before = await cards.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("aria-label")));
  const visible = (isVisible: boolean) => page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, value: !value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, isVisible);

  await visible(false);
  await page.clock.fastForward(65_000);
  expect(requests).toBe(0);
  await visible(true);
  await expect.poll(() => requests).toBe(1);
  await expect(page.locator("p[data-stale] strong")).toHaveText("Stale snapshot");
  expect(await cards.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("aria-label")))).toEqual(before);
  failure = 503;
  await page.clock.fastForward(60_100);
  await expect.poll(() => requests).toBe(2);
  await expect(cards).toHaveCount(30);
  failure = 0;
  const response = page.waitForResponse((item) => item.url().endsWith("/api/pixel-market") && item.ok());
  await page.clock.fastForward(60_100);
  expect((await response).headers()["cache-control"]).toBe("no-store");
  await expect(limit).toHaveValue("30");
  await expect(cards).toHaveCount(30);
  expect(requests).toBe(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("Pixel Market snapshot keeps valid volume and marks missing volume unavailable", () => {
  const fixture = { symbol: "test", name: "Test coin", market_cap: 100 };
  const { coins } = globalGalaxy([
    { ...fixture, id: "available", total_volume: 125.5 },
    { ...fixture, id: "zero", total_volume: 0 },
    { ...fixture, id: "missing" },
    { ...fixture, id: "invalid", total_volume: "125.5" },
  ], 0);
  expect(coins.map(({ volume }) => volume)).toEqual([125.5, 0, null, null]);
  expect(coins.map(({ cap }) => cap)).toEqual([100, 100, 100, 100]);
});

for (const width of [1440, 390, 320]) {
  test.describe(`Pixel Market at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: width < 500 });
    test("opens by default and shows selectable weighted cards", async ({ page }) => {
      test.skip(process.env.PLAYWRIGHT_LIVE_MARKET !== "1", "Requires a live CoinGecko feed");
      await page.goto("/market");
      await expect(page.getByRole("heading", { name: "Pixel Market", exact: true })).toBeVisible();
      const cards = page.getByRole("group", { name: "Pixel Market cards" });
      await expect(cards.getByRole("button")).toHaveCount(20);
      await expect(cards.locator('[aria-label="Featured coins"] button')).toHaveCount(3);
      expect(await cards.locator('[aria-label="Featured coins"] button').evaluateAll((buttons) => buttons.map((button) => (button as HTMLElement).dataset.id)))
        .toEqual(["bitcoin", "ethereum", "binancecoin"]);
      await expect(page.getByText("Card sizes are editorial", { exact: false })).toBeVisible();
      const limit = page.getByRole("combobox", { name: "Coin limit" });
      await expect(limit).toHaveValue("20");
      expect(await limit.locator("option").allTextContents()).toEqual(["20", "30", "50"]);
      await expect(page.getByRole("status")).toHaveAttribute("translate", "no");
      await expect(page.getByRole("region", { name: "Market statistics" })).toContainText("Shown tokens’ 24h volume sum");
      await expect(page.getByRole("region", { name: "Market statistics" })).toContainText("Total Market Cap");
      await limit.selectOption("30");
      await expect(page.getByRole("status")).toContainText("30 of 30 coins loaded");
      await expect(cards.getByRole("button")).toHaveCount(30);
      await limit.selectOption("50");
      await expect(cards.getByRole("button")).toHaveCount(50);
      await expect(page.getByRole("status")).toContainText("50 of 50 coins loaded");
      await limit.selectOption("20");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await expect(page.getByRole("region", { name: "Token details drawer" })).toHaveCount(0);
      await cards.getByRole("button", { name: /^ETH, Ethereum,/ }).click();
      await expect(page.getByRole("complementary", { name: "Selected coin" })).toContainText("Ethereum");
      await page.getByRole("button", { name: "Close token details" }).click();
      await page.getByRole("button", { name: "Market cap treemap" }).click();
      const bounds = page.getByRole("group", { name: "Pixel Market treemap" });
      await expect(bounds).toBeVisible();
      const first = bounds.getByRole("button").first();
      const second = bounds.getByRole("button").nth(1);
      const a = (await first.boundingBox())!;
      const b = (await second.boundingBox())!;
      expect(a.width * a.height).toBeGreaterThan(b.width * b.height);
      if (width < 500) await second.tap();
      else await second.click();
      await expect(second).toHaveAttribute("aria-pressed", "true");
      await expect(first).toHaveAttribute("aria-pressed", "false");
      await expect(page.getByRole("complementary", { name: "Selected coin" })).toContainText("Market cap");
      await expect(page.getByRole("complementary", { name: "Selected coin" }).getByRole("heading")).toHaveAttribute("translate", "no");
      await page.getByRole("button", { name: "Close token details" }).click();
      await page.getByText("Browse all shown coins").click();
      const entry = page.getByRole("button", { name: /ETH · Ethereum/ });
      await entry.click();
      await expect(entry).toHaveAttribute("aria-pressed", "true");
      await expect(bounds.getByRole("button", { name: /^ETH, Ethereum,/ })).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("button", { name: "Close token details" }).click();
      await page.getByRole("link", { name: "Global Galaxy", exact: true }).click();
      await expect(page).toHaveURL(/scope=galaxy/);
      await expect(page.getByLabel(/^Galaxy map/)).toBeVisible();
      await expect(page.getByRole("link", { name: "Solana Long Tail", exact: true })).toHaveAttribute("href", "/market?scope=solana");
    });
  });
}

test("keyboard accessibility: Escape key and focus restoration for token details drawer", async ({ page }) => {
  test.skip(process.env.PLAYWRIGHT_LIVE_MARKET !== "1", "Requires a live CoinGecko feed");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/market");
  const cardButton = page.getByRole("group", { name: "Pixel Market cards" }).getByRole("button").first();
  await cardButton.click();
  const drawer = page.getByRole("region", { name: "Token details drawer" });
  await expect(drawer).toBeVisible();
  const closeButton = page.getByRole("button", { name: "Close token details" });
  await expect(closeButton).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(cardButton).toBeFocused();
});
