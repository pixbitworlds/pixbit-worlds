import { layerLimit, type DocumentContent, type StudioDocument } from "./document";
import { blank, pack, type Pixels } from "./pixel-data";

export { layerLimit };

export type LayerAction =
  | { type: "add"; id: string }
  | { type: "delete" | "select" | "visibility"; id: string }
  | { type: "rename"; id: string; name: string }
  | { type: "move"; id: string; direction: -1 | 1 };

export function eraseVisiblePixels(doc: StudioDocument, mask?: Pixels): DocumentContent | undefined {
  let changed = false;
  const layers = doc.layers.map((layer) => {
    if (!layer.visible || !layer.pixels.some((pixel, index) => pixel && (!mask || mask[index]))) return layer;
    changed = true;
    return { ...layer, pixels: mask ? layer.pixels.map((pixel, index) => mask[index] ? 0 : pixel) : blank(doc.size) };
  });
  if (changed) return { layers, activeLayerId: doc.activeLayerId };
}

export function updateLayers(doc: StudioDocument, action: LayerAction): DocumentContent | undefined {
  const layers = doc.layers.slice();
  let activeLayerId = doc.activeLayerId;
  if (action.type === "add") {
    if (layers.length >= layerLimit) return;
    let number = layers.length + 1;
    while (layers.some((layer) => layer.name === `Layer ${number}`)) number++;
    layers.push({ id: action.id, name: `Layer ${number}`, order: layers.length, visible: true, pixels: blank(doc.size) });
    activeLayerId = action.id;
  } else {
    const index = layers.findIndex((layer) => layer.id === action.id);
    if (index < 0) return;
    const layer = layers[index];
    switch (action.type) {
      case "select":
        if (activeLayerId === layer.id) return;
        return { layers: doc.layers, activeLayerId: layer.id };
      case "delete":
        if (layers.length === 1) return;
        layers.splice(index, 1);
        if (activeLayerId === layer.id) activeLayerId = layers[Math.min(index, layers.length - 1)].id;
        break;
      case "visibility":
        layers[index] = { ...layer, visible: !layer.visible };
        break;
      case "rename": {
        const name = action.name.trim().slice(0, 48);
        if (!name || name === layer.name) return;
        layers[index] = { ...layer, name };
        break;
      }
      case "move": {
        const target = index + action.direction;
        if (target < 0 || target >= layers.length) return;
        [layers[index], layers[target]] = [layers[target], layer];
        break;
      }
    }
  }
  return { layers: layers.map((layer, order) => layer.order === order ? layer : { ...layer, order }), activeLayerId };
}

export function composite(doc: StudioDocument, activePixels?: Pixels): Pixels {
  const visible = doc.layers.filter((layer) => layer.visible);
  const sources = visible.map((layer) => layer.id === doc.activeLayerId && activePixels ? activePixels : layer.pixels);
  if (sources.length === 1) return sources[0];

  const result = blank(doc.size);
  const top = sources.at(-1);
  if (!top) return result;
  for (let index = 0; index < result.length; index++) {
    const topPixel = top[index];
    if ((topPixel & 255) === 255) {
      result[index] = topPixel;
      continue;
    }
    let red = 0, green = 0, blue = 0, alpha = 0;
    for (let layer = sources.length - 1; layer >= 0 && alpha < 1; layer--) {
      const pixel = sources[layer][index];
      const weight = (pixel & 255) / 255 * (1 - alpha);
      if (!weight) continue;
      alpha += weight;
      red += (pixel >>> 24) * weight;
      green += ((pixel >>> 16) & 255) * weight;
      blue += ((pixel >>> 8) & 255) * weight;
    }
    if (alpha) result[index] = pack(Math.round(red / alpha), Math.round(green / alpha),
      Math.round(blue / alpha), Math.round(alpha * 255));
  }
  return result;
}
