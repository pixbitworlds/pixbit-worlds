import { expect, test } from "@playwright/test";

const mint = "So11111111111111111111111111111111111111112";

for (const viewport of [{ width: 1440, height: 900 }, { width: 763, height: 251 }, { width: 320, height: 844 }]) {
  test.describe(`shared canvas at ${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: viewport.width < 800 });
    test("repeatedly opens below the drawing desk and keeps a selectable grid", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (/Encountered two children with the same key|hydration failed|missing-data-scroll-behavior/i.test(message.text())) {
          errors.push(message.text());
        }
      });
      await page.goto(`/market/world/${mint}`);
      const studio = page.locator(".studio");
      await expect(studio).toHaveAttribute("data-storage", "saved");
      const localCanvas = page.getByLabel("Pixel drawing canvas");
      const readDraft = () => localCanvas.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
      const draft = await readDraft();
      const shared = page.getByRole("region", { name: "Collaborative canvas" });
      test.skip(await shared.count() === 0, "Supabase public configuration is required to display the canvas");
      const canvas = shared.getByLabel(/Shared pixels/);
      const toggle = (name: string) => {
        const button = shared.getByRole("button", { name });
        return viewport.width < 800 ? button.tap() : button.click();
      };

      async function assertLayout() {
        await expect(studio).toHaveCount(1);
        await expect(shared).toHaveCount(1);
        const desk = (await studio.boundingBox())!;
        const footer = (await studio.locator(".studio-bottom").boundingBox())!;
        const panel = (await shared.boundingBox())!;
        expect(footer.y + footer.height).toBeLessThanOrEqual(desk.y + desk.height + 1);
        expect(panel.y).toBeGreaterThanOrEqual(desk.y + desk.height + 12);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
      }

      for (let repeat = 0; repeat < 3; repeat++) {
        await assertLayout();
        await toggle("Open shared canvas");
        await expect(canvas).toBeVisible();
        await assertLayout();
        const box = (await canvas.boundingBox())!;
        expect(box.width).toBeGreaterThan(180);
        expect(box.height).toBeCloseTo(box.width, 0);
        await expect(canvas).toHaveAttribute("width", "32");
        await expect(canvas).toHaveAttribute("height", "32");
        const grid = shared.locator("[data-shared-grid]");
        await expect(grid).toBeVisible();
        await expect(grid).toHaveCSS("pointer-events", "none");
        await expect(grid).toHaveCSS("background-size", "3.125% 3.125%, 3.125% 3.125%");
        const position = { x: box.width * 5.5 / 32, y: box.height * 6.5 / 32 };
        if (viewport.width < 800) await canvas.tap({ position });
        else await canvas.click({ position });
        await expect(shared.getByText(/Column 6, row 7/)).toBeVisible();
        await canvas.press("ArrowRight");
        await expect(shared.getByText(/Column 7, row 7/)).toBeVisible();
        await expect(shared.getByRole("button", { name: "Place pixel" })).toBeDisabled();
        await toggle("Close shared canvas");
        await expect(canvas).toHaveCount(0);
      }
      expect(await readDraft()).toBe(draft);
      expect(errors).toEqual([]);
    });
  });
}
