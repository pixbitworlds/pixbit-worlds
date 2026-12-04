import { expect, test } from "@playwright/test";

const viewports = [[640, 240], [667, 375], [740, 360], [763, 251], [844, 390], [932, 430], [1024, 600]];

for (const [width, height] of viewports) {
  test(`landscape ${width}×${height}: both editors keep a usable square canvas at all four sizes`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    for (const route of ["/studio", "/#studio"]) {
      await page.goto(route);
      await expect(page.locator(".studio")).toHaveAttribute("data-storage", "saved");
      const art = page.getByLabel("Pixel drawing canvas");
      if (width === 763 && route === "/studio") {
        await page.screenshot({ path: info.outputPath("studio-landscape.png"), fullPage: true });
      }
      let renderedWidth: number | undefined;
      for (const size of [16, 32, 64, 128]) {
        await page.getByLabel("Canvas size").selectOption(String(size));
        await expect(art).toHaveAttribute("width", String(size));
        const box = (await art.boundingBox())!;
        expect(box.width, `${route} canvas collapsed or became too small at ${width}×${height}`).toBeGreaterThanOrEqual(144);
        expect(box.height).toBe(box.width);
        expect(box.width).toBe(renderedWidth ?? box.width);
        renderedWidth = box.width;
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      }
      if (route === "/studio") {
        const button = (name: string) => page.getByRole("button", { name, exact: true });
        await button("Layers").click();
        await button("Add Layer").scrollIntoViewIfNeeded();
        await expect(button("Add Layer")).toBeInViewport();
        await button("Draw").click();
        await page.getByText("Selection & Move", { exact: true }).click();
        await page.getByText("Transform", { exact: true }).click();
        await button("Rotate 180°").scrollIntoViewIfNeeded();
        await expect(button("Rotate 180°")).toBeInViewport();
        await button("Selection").scrollIntoViewIfNeeded();
        await expect(button("Selection")).toBeInViewport();
      }
    }
  });
}

test.describe("short landscape touch", () => {
  test.use({ viewport: { width: 763, height: 251 }, hasTouch: true, isMobile: true });
  test("draw, pan and preserve the saved draft across viewport rotation", async ({ page }) => {
    await page.goto("/studio");
    await expect(page.locator(".studio")).toHaveAttribute("data-storage", "saved");
    await page.getByLabel("Canvas size").selectOption("32");
    const art = page.getByLabel("Pixel drawing canvas");
    const read = () => art.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
    await expect(art).toHaveAttribute("width", "32");
    const initial = await read();
    await art.scrollIntoViewIfNeeded();
    const box = (await art.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(read).not.toBe(initial);
    const drawn = await read();
    await expect(page.locator(".studio")).toHaveAttribute("data-storage", "saved");
    const zoom = page.getByRole("button", { name: "Zoom in", exact: true });
    for (let i = 0; i < 3; i++) await zoom.tap();
    await page.getByRole("button", { name: "Pan", exact: true }).tap();
    const stage = page.locator(".studio-stage");
    await stage.scrollIntoViewIfNeeded();
    await stage.evaluate((el) => el.scrollTo(0, 0));
    const area = (await stage.boundingBox())!;
    const x = area.x + area.width / 2, y = area.y + area.height / 2;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - 40, y: y - 45 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => stage.evaluate((el) => el.scrollLeft + el.scrollTop)).toBeGreaterThan(0);
    expect(await read()).toBe(drawn);
    await page.setViewportSize({ width: 360, height: 691 });
    expect(await read()).toBe(drawn);
    await page.setViewportSize({ width: 763, height: 251 });
    await page.reload();
    await expect(page.locator(".studio")).toHaveAttribute("data-storage", "saved");
    expect(await read()).toBe(drawn);
  });
});
