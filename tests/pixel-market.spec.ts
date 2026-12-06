import { expect, test } from "@playwright/test";

for (const width of [1440, 390, 320]) {
  test.describe(`Pixel Market at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: width < 500 });
    test("opens by default and shows selectable weighted cards", async ({ page }) => {
      test.skip(process.env.PLAYWRIGHT_LIVE_MARKET !== "1", "Requires a live CoinGecko feed");
      await page.goto("/market");
      await expect(page.getByRole("heading", { name: "Pixel Market", exact: true })).toBeVisible();
      const bounds = page.getByRole("group", { name: "Pixel Market treemap" });
      await expect(bounds).toBeVisible();
      const limit = page.getByRole("combobox", { name: "Coin limit" });
      await expect(limit).toHaveValue("10");
      expect(await limit.locator("option").allTextContents()).toEqual(["10", "25", "50"]);
      await limit.selectOption("25");
      await expect(page.getByRole("status")).toContainText("25 of 25 coins loaded");
      await limit.selectOption("50");
      await expect(page.getByRole("status")).toContainText("50 of 50 coins loaded");
      await limit.selectOption("10");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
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
      await page.getByText("Browse all shown coins").click();
      await expect(page.getByRole("button", { pressed: true }).last()).toBeVisible();
      await page.getByRole("link", { name: "Global Galaxy", exact: true }).click();
      await expect(page).toHaveURL(/scope=galaxy/);
      await expect(page.getByLabel(/^Galaxy map/)).toBeVisible();
      await expect(page.getByRole("link", { name: "Solana Long Tail", exact: true })).toHaveAttribute("href", "/market?scope=solana");
    });
  });
}
