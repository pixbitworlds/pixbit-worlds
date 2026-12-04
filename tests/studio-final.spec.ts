import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const canvas = (page: Page) => page.getByLabel("Pixel drawing canvas");
const storage = (page: Page, state = "saved") => expect(page.locator(".studio")).toHaveAttribute("data-storage", state);
async function open(page: Page) {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/studio");
  await storage(page);
  await page.getByLabel("Canvas size").selectOption("32");
  await page.getByText("Selection & Move", { exact: true }).click();
}

test("Pro shortcuts select tools, change view, edit and honor both modifier families", async ({ page }) => {
  await open(page);
  for (const [key, tool] of [["e","Eraser"],["g","Fill"],["l","Line"],["r","Rectangle"],["c","Circle"],["m","Selection"],["b","Pencil"]]) {
    await canvas(page).press(key);
    await expect(button(page, tool)).toHaveAttribute("aria-pressed", "true");
  }
  await canvas(page).press("]");
  await expect(page.getByLabel("Brush size")).toHaveValue("2");
  await canvas(page).press("[");
  await expect(page.getByLabel("Brush size")).toHaveValue("1");
  await canvas(page).press("+");
  await expect(button(page, "Reset zoom")).toHaveText("125%");
  await canvas(page).press("-");
  await expect(button(page, "Reset zoom")).toHaveText("100%");
  await canvas(page).press("h");
  await expect(button(page, "Pan")).toHaveAttribute("aria-pressed", "true");
  await canvas(page).press("h");
  await canvas(page).press("Space");
  await canvas(page).press("Meta+a");
  await expect(page.locator(".selection-outline")).toHaveAttribute("style", /width: 100%; height: 100%/);
  await canvas(page).press("v");
  await expect(button(page, "Move")).toHaveAttribute("aria-pressed", "true");
  await canvas(page).press("Meta+c");
  await canvas(page).press("Meta+x");
  await expect(button(page, "Clear")).toBeDisabled();
  await canvas(page).press("Meta+v");
  await expect(button(page, "Confirm Paste")).toBeVisible();
  await canvas(page).press("b");
  await expect(button(page, "Move")).toHaveAttribute("aria-pressed", "true");
  await canvas(page).press("Escape");
  await expect(button(page, "Confirm Paste")).toHaveCount(0);
  await canvas(page).press("Meta+z");
  await expect(button(page, "Clear")).toBeEnabled();
  await canvas(page).press("Control+y");
  await expect(button(page, "Clear")).toBeDisabled();
  await canvas(page).press("Control+z");
  await canvas(page).press("Meta+Shift+z");
  await expect(button(page, "Clear")).toBeDisabled();
  await canvas(page).press("Control+z");
  await canvas(page).press("Delete");
  await expect(button(page, "Clear")).toBeDisabled();
  await canvas(page).press("Meta+d");
  await expect(page.locator(".selection-outline")).toHaveCount(0);
  await button(page, "Hide Layer").click();
  await canvas(page).press("Control+a");
  await expect(page.locator(".selection-outline")).toHaveCount(0);
});

test("help Escape returns focus, editing and outside targets retain their keyboard defaults", async ({ page }) => {
  await open(page);
  const help = page.getByText("Keyboard shortcuts", { exact: true });
  await help.press("Enter");
  await expect(page.getByText("With focus inside Studio Pro, use Ctrl on Windows or Cmd on macOS.")).toBeVisible();
  await help.press("Escape");
  await expect(help).toBeFocused();
  await expect(help.locator("..")).not.toHaveAttribute("open", "");
  await button(page, "Rename").click();
  const input = page.getByLabel("Layer name");
  await input.fill("AB");
  await input.press("Control+a");
  await input.press("g");
  await expect(input).toHaveValue("g");
  await page.evaluate(() => {
    const editable = document.createElement("div");
    editable.id = "shortcut-editable";
    editable.contentEditable = "true";
    document.querySelector(".studio")!.append(editable);
  });
  await page.locator("#shortcut-editable").press("e");
  await expect(page.locator("#shortcut-editable")).toHaveText("e");
  await expect(button(page, "Pencil")).toHaveAttribute("aria-pressed", "true");
  expect(await page.locator("header").first().evaluate(el =>
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "d", ctrlKey: true, bubbles: true, cancelable: true })))).toBe(true);
});

test("pointer cancellation discards uncommitted shape and pencil strokes", async ({ page }) => {
  await open(page);
  const art = canvas(page);
  for (const key of ["l", "b"]) {
    await art.press(key);
    const b = (await art.boundingBox())!;
    await page.mouse.move(b.x + 24, b.y + 24);
    await page.mouse.down();
    await page.mouse.move(b.x + 90, b.y + 90);
    await art.dispatchEvent("pointercancel", { pointerId: 1, pointerType: "mouse" });
    await page.mouse.up();
    await expect(button(page, "Undo")).toBeDisabled();
    await expect(button(page, "Clear")).toBeDisabled();
  }
});

test("rapid confirmed edits are restored in order after reopening", async ({ page }) => {
  await open(page);
  await canvas(page).press("Space");
  for (let i = 0; i < 7; i++) {
    await canvas(page).press("ArrowRight");
    await canvas(page).press("Space");
  }
  const rgba = () => canvas(page).evaluate((node: HTMLCanvasElement) =>
    Array.from(node.getContext("2d")!.getImageData(0, 0, node.width, node.height).data));
  const before = await rgba();
  expect(before.filter((byte, index) => index % 4 === 3 && byte)).toHaveLength(8);
  await storage(page);
  await page.reload();
  await storage(page);
  expect(await rgba()).toEqual(before);
});

test("unavailable IndexedDB advertises unsaved state while leaving PNG export available", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", { get() { throw new DOMException("Blocked", "SecurityError"); } });
  });
  await page.goto("/studio");
  await storage(page, "unavailable");
  await expect(page.getByText("Draft not saved", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Export");
  await expect(button(page, "Export PNG")).toBeEnabled();
});

test.describe("touch pan", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("pans zoomed canvas without painting or scrolling the page", async ({ page }) => {
    await page.goto("/studio");
    await storage(page);
    for (let i=0;i<3;i++) await button(page, "Zoom in").tap();
    await button(page, "Pan").tap();
    const stage = page.locator(".studio-stage");
    await stage.scrollIntoViewIfNeeded();
    await stage.evaluate(e => e.scrollTo(0, 0));
    const box = (await stage.boundingBox())!;
    const before = await page.evaluate(() => scrollY);
    const cdp = await page.context().newCDPSession(page);
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await cdp.send("Input.dispatchTouchEvent", { type:"touchStart", touchPoints: [{x,y}] });
    await cdp.send("Input.dispatchTouchEvent", { type:"touchMove", touchPoints: [{x:x-50,y:y-50}] });
    await cdp.send("Input.dispatchTouchEvent", { type:"touchEnd", touchPoints: [] });
    await expect.poll(() => stage.evaluate(el => el.scrollTop + el.scrollLeft)).toBeGreaterThan(0);
    expect(await page.evaluate(() => scrollY)).toBe(before);
    await expect(button(page, "Undo")).toBeDisabled();
  });
});
