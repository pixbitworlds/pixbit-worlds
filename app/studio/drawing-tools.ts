import { drawLine, stamp, visitLine, type Pixels, type Point, type Size } from "./pixel-data";

export const mirrorModes = [
  ["off", "Off"], ["horizontal", "Horizontal Mirror"], ["vertical", "Vertical Mirror"], ["both", "Both"],
] as const;

export type MirrorMode = (typeof mirrorModes)[number][0];
export const shapeTools = ["Line", "Rectangle", "Circle"] as const;
export type ShapeTool = (typeof shapeTools)[number];

export function isShape(tool: string): tool is ShapeTool {
  return shapeTools.some((shape) => shape === tool);
}

export function mirrorAxes(mode: MirrorMode) {
  return {
    horizontal: mode === "horizontal" || mode === "both",
    vertical: mode === "vertical" || mode === "both",
  };
}

export function strokeLine(
  pixels: Pixels, size: Size, from: Point, to: Point, value: number, brush: number, mirror: MirrorMode,
) {
  if (mirror === "off") {
    drawLine(pixels, size, from, to, value, brush);
    return;
  }
  const { horizontal, vertical } = mirrorAxes(mirror);
  // Even-width brushes extend one pixel further to the right and bottom.
  const reflectedCenter = size - 1 - (brush % 2 === 0 ? 1 : 0);
  visitLine(from, to, (x, y) => {
    const reflectedX = reflectedCenter - x;
    const reflectedY = reflectedCenter - y;
    stamp(pixels, size, x, y, value, brush);
    if (horizontal) stamp(pixels, size, reflectedX, y, value, brush);
    if (vertical) stamp(pixels, size, x, reflectedY, value, brush);
    if (horizontal && vertical) stamp(pixels, size, reflectedX, reflectedY, value, brush);
  });
}

export function drawShape(
  pixels: Pixels, size: Size, shape: ShapeTool, from: Point, to: Point, value: number, brush: number,
) {
  if (shape === "Line") {
    drawLine(pixels, size, from, to, value, brush);
    return;
  }
  if (shape === "Rectangle") {
    const cornerX = { x: to.x, y: from.y };
    const cornerY = { x: from.x, y: to.y };
    drawLine(pixels, size, from, cornerX, value, brush);
    drawLine(pixels, size, cornerX, to, value, brush);
    drawLine(pixels, size, to, cornerY, value, brush);
    drawLine(pixels, size, cornerY, from, value, brush);
    return;
  }

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  // When the drag is exactly horizontal or vertical, keep the unselected
  // direction inside the canvas instead of collapsing at the far edge.
  const directionX = Math.sign(dx) || (from.x < size / 2 ? 1 : -1);
  const directionY = Math.sign(dy) || (from.y < size / 2 ? 1 : -1);
  const side = Math.min(
    Math.max(Math.abs(dx), Math.abs(dy)),
    directionX > 0 ? size - 1 - from.x : from.x,
    directionY > 0 ? size - 1 - from.y : from.y,
  );
  const left = Math.min(from.x, from.x + directionX * side);
  const top = Math.min(from.y, from.y + directionY * side);
  const radius = side / 2;
  for (let x = 0; x <= radius; x++) {
    const y = Math.round(radius - Math.sqrt(radius ** 2 - (x - radius) ** 2));
    for (const col of [x, side - x]) {
      for (const row of [y, side - y]) {
        stamp(pixels, size, left + col, top + row, value, brush);
        stamp(pixels, size, left + row, top + col, value, brush);
      }
    }
  }
}
