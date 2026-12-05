import { sizes, type Pixels, type Size } from "./pixel-data";

export const documentSchema = 3;
export const historyLimit = 40;
export const layerLimit = 12;

export type StudioLayer = {
  id: string;
  name: string;
  order: number;
  visible: boolean;
  pixels: Pixels;
};

export type DocumentContent = {
  layers: StudioLayer[];
  activeLayerId: string;
};

export type StudioDocument = DocumentContent & {
  id: string;
  size: Size;
  schemaVersion: typeof documentSchema;
  revision: number;
};

export type DocumentHistory = {
  current: StudioDocument;
  past: DocumentContent[];
  future: DocumentContent[];
};

export function documentId(size: Size, scope = "") {
  return scope ? `world-${scope}-${size}` : `studio-${size}`;
}

export function makeDocument(size: Size, pixels: Pixels, scope = ""): StudioDocument {
  const id = documentId(size, scope);
  const layerId = `${id}-base`;
  return {
    id, size, schemaVersion: documentSchema, revision: 0, activeLayerId: layerId,
    layers: [{ id: layerId, name: "Layer 1", order: 0, visible: true, pixels }],
  };
}

export function validateDocument(value: unknown, size: Size, scope = ""): StudioDocument {
  const doc = value as StudioDocument | null;
  if (!doc || doc.id !== documentId(size, scope) || !sizes.includes(doc.size) || doc.size !== size ||
    doc.schemaVersion !== documentSchema || !Number.isSafeInteger(doc.revision) || doc.revision < 0 ||
    !Array.isArray(doc.layers) || doc.layers.length === 0 || doc.layers.length > layerLimit ||
    !doc.layers.every((layer, index) => layer && typeof layer.id === "string" && !!layer.id &&
      typeof layer.name === "string" && layer.order === index && typeof layer.visible === "boolean" &&
      Array.isArray(layer.pixels) && layer.pixels.length === size * size &&
      layer.pixels.every((pixel) => Number.isInteger(pixel) && pixel >= 0 && pixel <= 0xffffffff)) ||
    new Set(doc.layers.map((layer) => layer.id)).size !== doc.layers.length ||
    !doc.layers.some((layer) => layer.id === doc.activeLayerId)) {
    throw new Error(`Invalid or unsupported studio document: ${size}`);
  }
  return doc;
}

export function activePixels(doc: StudioDocument): Pixels {
  return doc.layers.find((layer) => layer.id === doc.activeLayerId)!.pixels;
}

export function openHistory(current: StudioDocument): DocumentHistory {
  return { current, past: [], future: [] };
}

function content({ layers, activeLayerId }: StudioDocument): DocumentContent {
  return { layers, activeLayerId };
}

function advance(current: StudioDocument, next: DocumentContent): StudioDocument {
  return { ...current, ...next, revision: current.revision + 1 };
}

export function commitContent(history: DocumentHistory, next: DocumentContent): DocumentHistory {
  return {
    current: advance(history.current, next),
    past: [...history.past.slice(1 - historyLimit), content(history.current)],
    future: [],
  };
}

export function commitPixels(history: DocumentHistory, pixels: Pixels): DocumentHistory {
  const doc = history.current;
  const previous = activePixels(doc);
  if (pixels.every((pixel, index) => pixel === previous[index])) return history;
  return commitContent(history, {
    activeLayerId: doc.activeLayerId,
    layers: doc.layers.map((layer) => layer.id === doc.activeLayerId ? { ...layer, pixels } : layer),
  });
}

export function undoDocument(history: DocumentHistory): DocumentHistory {
  const last = history.past.at(-1);
  if (!last) return history;
  return {
    current: advance(history.current, last),
    past: history.past.slice(0, -1),
    future: [content(history.current), ...history.future],
  };
}

export function redoDocument(history: DocumentHistory): DocumentHistory {
  const next = history.future[0];
  if (!next) return history;
  return {
    current: advance(history.current, next),
    past: [...history.past, content(history.current)],
    future: history.future.slice(1),
  };
}
