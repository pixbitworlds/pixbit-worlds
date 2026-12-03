import { expect, test } from "@playwright/test";

test("translated status text survives layer changes, canvas size changes and a reload", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const size = page.getByLabel("Canvas size");
  const draft = page.locator('.studio[data-storage="saved"]');

  await page.goto("/studio");
  await expect(draft).toBeVisible();
  await size.selectOption("32");
  await button("Layers").click();
  await button("Add Layer").click();
  await button("Rename").click();
  await page.getByLabel("Layer name").fill("Persistent layer");
  await button("Save").click();
  const art = page.getByLabel("Pixel drawing canvas");
  await art.click();
  await button("Hide Layer").click();
  const status = page.getByRole("status");
  await expect(status).toContainText("Persistent layer is hidden");

  // Page translators and extensions can replace React's original text node
  // with a nested wrapper containing the translated text.
  expect(await status.evaluate((element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const node = walker.nextNode();
    if (!node?.textContent) return false;
    const translated = document.createElement("font");
    const nested = document.createElement("font");
    nested.textContent = "Translated status";
    translated.append(nested);
    node.parentNode!.replaceChild(translated, node);
    return true;
  })).toBe(true);

  await button("Show Layer").click();
  expect(errors.map((error) => error.message)).toEqual([]);
  await expect(status).not.toContainText("Translated status");

  await button("Hide Layer").click();
  await expect(status).toContainText("Persistent layer is hidden");
  expect(await status.evaluate((element) => {
    const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode();
    if (!text?.parentElement) return false;
    const replacement = document.createElement("span");
    replacement.textContent = "Extension replacement";
    text.parentElement.replaceChild(replacement, text);
    return true;
  })).toBe(true);
  await button("Show Layer").click();
  await expect(status).not.toContainText("Extension replacement");
  expect(errors.map((error) => error.message)).toEqual([]);

  await button("Preview").click();
  await expect(page.getByLabel("Composite preview")).toBeVisible();
  await size.selectOption("64");
  await expect(page.getByLabel("Composite preview")).toHaveAttribute("width", "64");
  await size.selectOption("32");
  await expect(page.getByLabel("Composite preview")).toHaveAttribute("width", "32");
  await expect(draft).toBeVisible();

  await page.reload();
  await expect(draft).toBeVisible();
  await expect(size).toHaveValue("32");
  await button("Layers").click();
  await expect(button("Select layer Persistent layer")).toHaveAttribute("aria-pressed", "true");
  await expect(button("Hide Layer")).toBeEnabled();
  await expect.poll(() => art.evaluate((canvas: HTMLCanvasElement) =>
    canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data
      .some((channel, index) => index % 4 === 3 && channel > 0))).toBe(true);
  expect(await page.evaluate(() => (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).type))
    .toBe("reload");
  expect(errors.map((error) => error.message)).toEqual([]);
});
