import { expect, test } from "@playwright/test";
import { exportScales, maxExportEdge, pack, scalePixels, sizes, standardExportScale } from "../app/studio/pixel-data";

test("nearest-neighbor export keeps color, transparency and pixel edges", () => {
  const size = 16;
  const pixels = Array<number>(size * size).fill(0);
  pixels[0] = pack(247, 147, 26, 255);
  pixels[1] = pack(10, 20, 30, 128);
  const scale = standardExportScale(size);
  expect(scale).toBe(64);
  expect(scalePixels(pixels, size, 1)).toBe(pixels);
  const scaled = scalePixels(pixels, size, scale);
  expect(scaled).toHaveLength(1024 * 1024);
  expect(scaled[0]).toBe(pixels[0]);
  expect(scaled[63]).toBe(pixels[0]);
  expect(scaled[63 * 1024]).toBe(pixels[0]);
  expect(scaled[64]).toBe(pixels[1]);
  expect(scaled[64 + 63]).toBe(pixels[1]);
  expect(scaled[63 * 1024 + 64]).toBe(pixels[1]);
  expect(scaled[63 * 1024 + 127]).toBe(pixels[1]);
  expect(scaled[128]).toBe(0);
  expect(scaled[64 * 1024]).toBe(0);
  expect(scaled[64 * 1024 + 64]).toBe(0);
});

test("1024 is the standard edge and output never exceeds 2048", () => {
  for (const size of sizes) {
    expect(size * standardExportScale(size)).toBe(1024);
    for (const scale of exportScales) {
      const edge = size * scale;
      expect(edge <= maxExportEdge || scale > 2048 / size).toBe(true);
    }
  }
  expect(128 * 32).toBeGreaterThan(maxExportEdge);
  expect(128 * 64).toBeGreaterThan(maxExportEdge);
  expect(64 * 64).toBeGreaterThan(maxExportEdge);
  expect(32 * 64).toBe(maxExportEdge);
});

test("Studio disables export scales above 2048 and defaults to 1024", async ({ page }) => {
  await page.goto("/studio");
  const scale = page.getByLabel("Export scale");
  await expect(scale).toHaveValue("64");
  await page.getByLabel("Canvas size").selectOption("128");
  await expect(scale).toHaveValue("8");
  await expect(scale.locator("option[value='32']")).toBeDisabled();
  await expect(scale.locator("option[value='64']")).toBeDisabled();
  await expect(scale.locator("option[value='16']")).toBeEnabled();
  await page.getByLabel("Canvas size").selectOption("64");
  await expect(scale).toHaveValue("16");
  await expect(scale.locator("option[value='64']")).toBeDisabled();
  await expect(scale.locator("option[value='32']")).toBeEnabled();
});
