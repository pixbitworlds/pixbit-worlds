import { expect, test, type Page } from "@playwright/test";

const v1 = "pixbit-worlds:studio:v1";
const v2 = "pixbit-worlds:studio:v2:";
const blueHalf = 0x20408080;
const documents = (page: Page) => page.evaluate(async () => {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("pixbit-worlds-studio");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<Array<{
      id: string; size: number; revision: number; schemaVersion: number; activeLayerId: string;
      layers: Array<{ id: string; name: string; order: number; visible: boolean; pixels: number[] }>;
    }>>((resolve, reject) => {
      const request = database.transaction("documents").objectStore("documents").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
});
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const storage = (page: Page, state = "saved") => expect(page.locator(".studio")).toHaveAttribute("data-storage", state);

test("migrates V1 and V2 safely exactly once and retains both backups", async ({ page }) => {
  await page.addInitScript(({ v1, v2, blueHalf }) => {
    if (localStorage.getItem(v1)) return;
    localStorage.setItem(v1, JSON.stringify({ size: 16, pixels: {
      16: Array(256).fill(1), 32: Array(1024).fill(1),
    } }));
    localStorage.setItem(v2 + "32", JSON.stringify(Array(1024).fill(blueHalf)));
    localStorage.setItem(v2 + "size", "32");
  }, { v1, v2, blueHalf });
  await page.goto("/studio");
  await storage(page);
  await expect(page.getByLabel("Pixel drawing canvas")).toHaveAttribute("width", "32");
  const first = await documents(page);
  expect(first).toHaveLength(4);
  for (const doc of first) {
    expect(doc.schemaVersion).toBe(3);
    expect(doc.revision).toBe(0);
    expect(doc.layers).toHaveLength(1);
    expect(doc.activeLayerId).toBe(doc.layers[0].id);
    expect(doc.layers[0]).toMatchObject({ name: "Layer 1", order: 0, visible: true });
    expect(doc.layers[0].pixels).toHaveLength(doc.size ** 2);
  }
  expect(first.find((doc) => doc.size === 16)?.layers[0].pixels[0]).toBe(0xf7931aff);
  expect(first.find((doc) => doc.size === 32)?.layers[0].pixels[0]).toBe(blueHalf);
  await page.reload();
  await storage(page);
  expect(await documents(page)).toEqual(first);
  await button(page, "Clear").click();
  await storage(page);
  const after = await documents(page);
  expect(after).toHaveLength(4);
  expect(after.find((doc) => doc.size === 32)?.revision).toBe(1);
  expect(await page.evaluate(({ v1, v2 }) => [
    JSON.parse(localStorage.getItem(v1)!).pixels[16][0],
    JSON.parse(localStorage.getItem(v2 + "32")!)[0],
  ], { v1, v2 })).toEqual([1, blueHalf]);
});

test("a failed migration creates no partial drafts and preserves its source", async ({ page }) => {
  await page.addInitScript(({ v1 }) => {
    localStorage.setItem(v1, JSON.stringify({ size: 32, pixels: { 32: Array(1024).fill(1) } }));
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === "documents" && args[0]?.size === 32) {
        throw new DOMException("Simulated quota failure", "QuotaExceededError");
      }
      return add.apply(this, args);
    };
  }, { v1 });
  await page.goto("/studio");
  await storage(page, "unavailable");
  await expect(button(page, "Export PNG")).toBeEnabled();
  expect(await documents(page)).toEqual([]);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).pixels[32][0], v1)).toBe(1);
});

test("a failed write leaves the persisted draft intact and remains exportable", async ({ page }) => {
  await page.goto("/studio");
  await storage(page);
  const before = await documents(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "documents") throw new DOMException("Simulated disk failure", "QuotaExceededError");
      return put.apply(this, args);
    };
  });
  await button(page, "Clear").click();
  await storage(page, "unavailable");
  await expect(page.getByRole("status")).toContainText("Could not save this canvas");
  await expect(button(page, "Export PNG")).toBeEnabled();
  expect(await documents(page)).toEqual(before);
  await page.reload();
  await storage(page);
  await expect(button(page, "Clear")).toBeEnabled();
  expect(await documents(page)).toEqual(before);
});

test("a stale tab and its later edits cannot overwrite the winning revision", async ({ page, context }) => {
  await page.goto("/studio");
  await storage(page);
  const stale = await context.newPage();
  await stale.addInitScript(() => {
    Object.defineProperty(window, "BroadcastChannel", { value: undefined });
    window.addEventListener("focus", (event) => event.stopImmediatePropagation(), { capture: true });
  });
  await stale.goto("/studio");
  await storage(stale);
  await button(page, "Clear").click();
  await storage(page);
  const winner = await documents(page);
  expect(winner.find((doc) => doc.size === 16)?.revision).toBe(1);
  await stale.getByLabel("Pixel drawing canvas").click();
  await storage(stale, "unavailable");
  await expect(stale.getByRole("status")).toContainText("Another tab saved this canvas");
  await button(stale, "Undo").click();
  await button(stale, "Redo").click();
  expect(await documents(page)).toEqual(winner);
  await expect(button(stale, "Export PNG")).toBeEnabled();
});

test("an idle tab receives a newer draft without reloading", async ({ page, context }) => {
  await page.goto("/studio");
  await storage(page);
  const other = await context.newPage();
  await other.goto("/#studio");
  await storage(other);
  await expect(button(other, "Clear")).toBeEnabled();
  await button(page, "Clear").click();
  await storage(page);
  await expect(button(other, "Clear")).toBeDisabled();
});
