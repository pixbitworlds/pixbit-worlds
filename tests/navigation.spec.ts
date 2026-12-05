import { expect, test } from "@playwright/test";

const wrappedSol = "So11111111111111111111111111111111111111112";
const otherMint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

for (const mobile of [false, true]) {
  test.describe(mobile ? "mobile navigation" : "desktop navigation", () => {
    test.use({ viewport: { width: mobile ? 320 : 1440, height: 844 }, hasTouch: mobile });

    test("opens Market, the featured world and every home section from nested pages", async ({ page }) => {
      const nav = page.getByRole("navigation", { name: mobile ? "Mobile navigation" : "Main navigation" });
      const menu = page.locator(".mobile-menu");
      const follow = async (label: string) => {
        if (mobile) await menu.locator("summary").tap();
        const link = nav.getByRole("link", { name: label, exact: true });
        if (mobile) {
          await link.tap();
          await expect(menu).not.toHaveAttribute("open", "");
        } else await link.click();
      };

      await page.goto("/studio");
      await follow("Market");
      await expect(page).toHaveURL(/\/market$/);
      const featured = page.getByRole("link", { name: "Open Wrapped SOL World", exact: true });
      await expect(featured).toBeVisible();
      if (mobile) await featured.tap();
      else await featured.click();
      await expect(page).toHaveURL(new RegExp(`/market/world/${wrappedSol}$`));
      await expect(page.getByText(wrappedSol, { exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(mobile ? 320 : 1440);

      await page.goto(`/market/world/${otherMint}`);
      const back = page.getByRole("link", { name: "Back to Market", exact: true });
      if (mobile) await back.tap();
      else await back.click();
      await expect(page).toHaveURL(/\/market$/);

      for (const [label, id] of [["Worlds", "worlds"], ["About", "about"], ["Roadmap", "roadmap"], ["Community", "community"]]) {
        await page.goto(`/market/world/${wrappedSol}`);
        await follow(label);
        await expect(page).toHaveURL(new RegExp(`/#${id}$`));
        await expect(page.locator(`#${id} h2`)).toBeInViewport();
      }
    });
  });
}
