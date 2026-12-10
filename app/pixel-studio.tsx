"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import {
  blank, canvasPoint, decodePng, exportScales, flood, fromHex, maxExportEdge,
  paint, palette, scalePixels, sizes, stamp, standardExportScale, toHex,
  type Pixels, type Point, type Size,
} from "./studio/pixel-data";
import { Icon } from "./icons";
import { activePixels } from "./studio/document";
import { useStudioDrafts, type WorldDraft } from "./studio/use-studio-drafts";
import { composite } from "./studio/layers";
import { LayersPanel } from "./studio/layers-panel";
import { drawShape, isShape, mirrorAxes, mirrorModes, shapeTools, strokeLine, type MirrorMode, type ShapeTool } from "./studio/drawing-tools";

import { useRegionEdit, type RegionDrag } from "./studio/use-region-edit";

const tools = [
  ["Pencil", "pencil"], ["Eraser", "eraser"], ["Fill", "fill"], ["Eyedropper", "dropper"],
] as const;
const transforms = [
  ["flipHorizontal", "Flip Horizontal", "flipHorizontal", "Reflect left to right"],
  ["flipVertical", "Flip Vertical", "flipVertical", "Reflect top to bottom"],
  ["left", "Rotate Left", "rotateLeft", "Rotate 90° counterclockwise"],
  ["right", "Rotate Right", "rotateRight", "Rotate 90° clockwise"],
  ["half", "Rotate 180°", "rotateHalf", "Rotate by half a turn"],
] as const;

type Tool = (typeof tools)[number][0] | ShapeTool | "Selection" | "Move";
const toolKeys = {
  b: "Pencil", e: "Eraser", g: "Fill", l: "Line", r: "Rectangle", c: "Circle", m: "Selection", v: "Move",
} as const satisfies Record<string, Tool>;
const toolTitles = Object.fromEntries(Object.entries(toolKeys).map(([key, tool]) => [tool, `${tool} (${key.toUpperCase()})`]));
const brushWidths = [1, 2, 3, 4, 6, 8];
const storageLabels = {
  preparing: "Preparing draft", saving: "Saving draft", saved: "Saved on this device", unavailable: "Draft not saved",
};
type Stroke = {
  id: number | "keyboard"; pixels: Pixels; last: Point; value: number; brush: number;
  revision: number; allVisible: boolean; mirror: MirrorMode; shape?: ShapeTool; origin: Point;
};

function TouchButton({ onClick, ...props }: Omit<ComponentProps<"button">, "onClick"> & { onClick: () => void }) {
  const touch = useRef<{ id: number; x: number; y: number } | null>(null);
  const handledTouch = useRef(false);
  return <button {...props}
    onPointerDown={(event) => {
      handledTouch.current = false;
      touch.current = event.pointerType === "touch" ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    }}
    onPointerCancel={() => { touch.current = null; }}
    onPointerUp={(event) => {
      const start = touch.current;
      touch.current = null;
      if (!start || start.id !== event.pointerId ||
        Math.hypot(start.x - event.clientX, start.y - event.clientY) > 8) return;
      const target = event.currentTarget;
      if (!target.contains(document.elementFromPoint(event.clientX, event.clientY))) return;
      handledTouch.current = true;
      onClick();
    }}
    onClick={(event) => {
      if (!handledTouch.current || event.detail === 0) onClick();
      handledTouch.current = false;
    }} />;
}

export default function PixelStudio({ pro = false, world }: { pro?: boolean; world?: WorldDraft }) {
  const CanvasAction = pro ? TouchButton : "button";
  const [tool, setTool] = useState<Tool>("Pencil");
  const [mirror, setMirror] = useState<MirrorMode>("off");
  const [color, setColor] = useState(fromHex("#F7931A"));
  const [brush, setBrush] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [grid, setGrid] = useState(true);
  const [pan, setPan] = useState(false);
  const [full, setFull] = useState(false);
  const [notice, setNotice] = useState("");
  const [exportScale, setExportScale] = useState(standardExportScale(16));
  const [cursor, setCursor] = useState<Point | null>(null);
  const [panel, setPanel] = useState<"Tools" | "Draw" | "Layers" | "Preview">("Tools");
  const [drawing, setDrawing] = useState(false);
  const studio = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const shortcutHelp = useRef<HTMLDetailsElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const paintFrame = useRef<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const zoomAnchor = useRef<Point | null>(null);
  const upload = useRef<HTMLInputElement>(null);
  const importSequence = useRef(0);
  const panStart = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const stroke = useRef<Stroke | null>(null);
  const regionGesture = useRef<RegionDrag | null>(null);
  const activeGesture = useMemo(() => ({ get current() { return stroke.current || regionGesture.current; } }), []);
  const { size, ready, draft, storageState, storageNotice, changeSize, commit, undo, redo, applyLayer, eraseVisible } = useStudioDrafts(activeGesture, world);
  const [scaleSize, setScaleSize] = useState(size);
  let activeScale = exportScale;
  if (size !== scaleSize) {
    activeScale = standardExportScale(size);
    setScaleSize(size);
    setExportScale(activeScale);
  }
  const { current: doc, past, future } = draft;
  const current = activePixels(doc);
  const layer = doc.layers.find((item) => item.id === doc.activeLayerId)!;
  const image = useMemo(() => composite(doc), [doc]);
  const region = useRegionEdit({ owner: `${doc.id}:${doc.activeLayerId}:${size}`, size,
    revision: doc.revision, pixels: current, visible: layer.visible, gesture: regionGesture, commit });
  const renderedImage = useMemo(() => region.preview ? composite(doc, region.preview) : image, [doc, image, region.preview]);
  const regionTool = tool === "Selection" || tool === "Move";
  const busy = drawing || region.dragging;
  const locked = busy || !!region.pending;
  const eraseAllVisible = !pro && tool === "Eraser";
  const mirrorMode = pro && (tool === "Pencil" || tool === "Eraser") ? mirror : "off";
  const axes = mirrorAxes(mirrorMode);
  const canClear = pro
    ? layer.visible && current.some(Boolean)
    : doc.layers.some((item) => item.visible && item.pixels.some(Boolean));

  useEffect(() => {
    if (canvas.current) paint(canvas.current, renderedImage, size);
    const thumbnail = preview.current;
    const showThumbnail = () => {
      if (thumbnail?.offsetWidth && !stroke.current) paint(thumbnail, renderedImage, size);
    };
    const observer = thumbnail && new ResizeObserver(showThumbnail);
    if (thumbnail) observer?.observe(thumbnail);
    showThumbnail();
    return () => {
      observer?.disconnect();
      if (paintFrame.current !== null) cancelAnimationFrame(paintFrame.current);
      paintFrame.current = null;
    };
  }, [renderedImage, size]);

  useEffect(() => {
    if (pro) return;
    const section = studio.current?.closest("#studio");
    const header = document.querySelector(".site-header");
    if (!section || !header) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let aligned = false;
    const track = () => {
      if (width !== window.innerWidth || height !== window.innerHeight) return;
      aligned = Math.abs(section.getBoundingClientRect().top - header.getBoundingClientRect().bottom) < 3;
    };
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      if (aligned && width >= 731) section.scrollIntoView({ block: "start", behavior: "instant" });
      track();
    };
    track();
    window.addEventListener("scroll", track, { passive: true });
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("scroll", track);
      window.removeEventListener("resize", resize);
    };
  }, [pro]);

  useLayoutEffect(() => {
    const area = stage.current;
    const image = canvas.current?.getBoundingClientRect();
    const anchor = zoomAnchor.current;
    if (!area || !image || !anchor) return;
    zoomAnchor.current = null;
    const viewport = area.getBoundingClientRect();
    area.scrollBy(
      image.left + image.width * anchor.x - viewport.left - area.clientWidth / 2,
      image.top + image.height * anchor.y - viewport.top - area.clientHeight / 2,
    );
  }, [zoom]);

  useEffect(() => {
    const host = studio.current;
    const update = () => {
      if (document.fullscreenElement === host) setFull(true);
      else setFull(false);
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !document.fullscreenElement) setFull(false);
    };
    document.addEventListener("fullscreenchange", update);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", update);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  function point(event: PointerEvent<HTMLCanvasElement>): Point {
    return canvasPoint(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect(), size);
  }

  function renderStroke() {
    if (paintFrame.current !== null) return;
    paintFrame.current = requestAnimationFrame(() => {
      paintFrame.current = null;
      if (!stroke.current) return;
      const active = stroke.current;
      const pixels = active.allVisible
        ? image.map((pixel, index) => active.pixels[index] ? 0 : pixel)
        : composite(doc, active.pixels);
      if (canvas.current) paint(canvas.current, pixels, size);
      if (preview.current?.offsetWidth) paint(preview.current, pixels, size);
    });
  }

  function updateStroke(active: Stroke, cell: Point) {
    if (active.shape) {
      active.pixels = current.slice();
      drawShape(active.pixels, size, active.shape, active.origin, cell, active.value, active.brush);
    } else {
      strokeLine(active.pixels, size, active.last, cell, active.value, active.brush, active.mirror);
    }
    active.last = cell;
    renderStroke();
  }

  function startStroke(id: Stroke["id"], cell: Point) {
    const active: Stroke = {
      id, origin: cell, last: cell, pixels: eraseAllVisible ? blank(size) : current.slice(),
      value: eraseAllVisible ? 1 : tool === "Eraser" ? 0 : color,
      brush, revision: doc.revision, allVisible: eraseAllVisible, mirror: mirrorMode,
      shape: isShape(tool) ? tool : undefined,
    };
    stroke.current = active;
    setDrawing(true);
    updateStroke(active, cell);
  }

  function endStroke(active: Stroke, cancel = false) {
    stroke.current = null;
    setDrawing(false);
    if (!cancel) {
      const accepted = active.allVisible
        ? eraseVisible(active.pixels, size, active.revision)
        : commit(active.pixels, size, active.revision);
      if (accepted && !active.shape) return;
      if (accepted && active.pixels.some((pixel, index) => pixel !== current[index])) return;
    }
    // A reverted preview may be the last thing on screen after a canceled or no-op drag.
    if (canvas.current) paint(canvas.current, image, size);
    if (preview.current?.offsetWidth) paint(preview.current, image, size);
  }

  function applySingle(cell: Point) {
    if (tool === "Eyedropper") {
      const sampled = image[cell.y * size + cell.x];
      if (sampled) {
        setColor(sampled);
        setTool("Pencil");
        setNotice(`Sampled ${toHex(sampled)}.`);
      } else setNotice("This pixel is transparent.");
      return;
    }
    if (eraseAllVisible) {
      const mask = blank(size);
      stamp(mask, size, cell.x, cell.y, 1, brush);
      eraseVisible(mask, size, doc.revision);
      return;
    }
    if (!layer.visible) return;
    if (tool === "Fill") {
      commit(flood(current, size, cell, color));
      return;
    }
    const pixels = current.slice();
    strokeLine(pixels, size, cell, cell, tool === "Eraser" ? 0 : color, brush, mirrorMode);
    commit(pixels);
  }

  function begin(event: PointerEvent<HTMLCanvasElement>) {
    if (!ready || pan || stroke.current || event.button !== 0) return;
    const cell = point(event);
    setCursor(null);
    if (regionTool || region.pending || regionGesture.current) {
      if (region.begin(event.pointerId, cell, tool === "Move")) {
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        setCursor(null);
      }
      return;
    }
    if (tool === "Fill" || tool === "Eyedropper") { applySingle(cell); return; }
    if (!layer.visible && !eraseAllVisible) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    startStroke(event.pointerId, cell);
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (regionGesture.current) { region.update(event.pointerId, point(event)); return; }
    const active = stroke.current;
    if (!active || active.id !== event.pointerId) return;
    const cell = point(event);
    if (cell.x === active.last.x && cell.y === active.last.y) return;
    updateStroke(active, cell);
  }

  function finish(event: PointerEvent<HTMLCanvasElement>) {
    if (regionGesture.current) {
      region.finish(event.pointerId, point(event), event.type === "pointerup");
      return;
    }
    const active = stroke.current;
    if (!active || active.id !== event.pointerId) return;
    if (event.type === "pointerup") move(event);
    endStroke(active, event.type !== "pointerup" && (pro || !!active.shape));
  }

  function keyboard(event: KeyboardEvent<HTMLCanvasElement>) {
    if (!ready) return;
    if (regionGesture.current || region.pending || regionTool) {
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        if (event.key === "Enter") region.confirmPaste();
        return;
      }
      if (locked && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        return;
      }
    }
    const active = stroke.current;
    if (!pro && active && event.key === "Escape" && active.shape) {
      event.preventDefault();
      event.stopPropagation();
      endStroke(active, true);
      return;
    }
    if (active && active.id !== "keyboard") return;
    const position = cursor ?? { x: 0, y: 0 };
    const directions: Record<string, Point> = {
      ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
    };
    const direction = directions[event.key];
    if (!pro && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (!active) { if (event.shiftKey) redo(); else undo(); }
    } else if (direction) {
      event.preventDefault();
      const limit = (n: number) => Math.min(size - 1, Math.max(0, n));
      const next = { x: limit(position.x + direction.x), y: limit(position.y + direction.y) };
      setCursor(next);
      if (active) updateStroke(active, next);
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      setCursor(position);
      if (active) endStroke(active);
      else if (isShape(tool)) {
        if (layer.visible && !pan) startStroke("keyboard", position);
      } else applySingle(position);
    }
  }

  async function importPng(file: File) {
    if (!layer.visible || activeGesture.current || region.pending) return;
    const sequence = ++importSequence.current;
    try {
      const pixels = await decodePng(file, size);
      if (sequence !== importSequence.current) return;
      if (activeGesture.current) { setNotice("Finish drawing before importing."); return; }
      if (!commit(pixels, size, draft.current.revision)) {
        setNotice("This canvas changed during import. Choose the PNG again.");
        return;
      }
      setNotice(`PNG imported into the ${size} × ${size} canvas. Undo restores the previous draft.`);
    } catch {
      if (sequence === importSequence.current) setNotice("Could not import the image. Choose a valid PNG file.");
    }
  }

  function exportPng() {
    const scale = size * activeScale <= maxExportEdge ? activeScale : standardExportScale(size);
    const edge = size * scale;
    const output = document.createElement("canvas");
    output.width = output.height = edge;
    paint(output, scalePixels(image, size, scale), edge);
    output.toBlob((blob) => {
      if (!blob) { setNotice("PNG export failed."); return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = scale === 1 ? `pixbit-${size}x${size}.png` : `pixbit-${size}x${size}@${scale}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("PNG exported.");
    }, "image/png");
  }

  async function toggleFull() {
    if (document.fullscreenElement === studio.current) { await document.exitFullscreen(); return; }
    if (full) { setFull(false); return; }
    try {
      if (!studio.current?.requestFullscreen) { setFull(true); return; }
      await studio.current.requestFullscreen();
    } catch { setFull(true); }
  }

  function zoomBy(amount: number) {
    const next = Math.max(.5, Math.min(3, zoom + amount));
    const area = stage.current;
    const image = canvas.current?.getBoundingClientRect();
    if (next === zoom || activeGesture.current || !area || !image) return;
    const viewport = area.getBoundingClientRect();
    zoomAnchor.current = {
      x: (viewport.left + area.clientWidth / 2 - image.left) / image.width,
      y: (viewport.top + area.clientHeight / 2 - image.top) / image.height,
    };
    setZoom(next);
  }

  function studioKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || !(event.target instanceof Element) ||
        event.target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) return;
    const key = event.key.toLowerCase();
    if (key === "escape") {
      const active = stroke.current;
      const id = regionGesture.current?.id ?? active?.id;
      const canceled = region.cancel();
      if (active) endStroke(active, true);
      if (typeof id === "number" && canvas.current?.hasPointerCapture(id)) canvas.current.releasePointerCapture(id);
      if (active || canceled) event.preventDefault();
      else if (shortcutHelp.current?.open) {
        shortcutHelp.current.open = false;
        shortcutHelp.current.querySelector("summary")?.focus();
        event.preventDefault();
      }
      return;
    }
    if (!ready || locked || activeGesture.current || event.altKey) return;
    if (event.ctrlKey || event.metaKey) {
      if (key === "z" || (key === "y" && event.ctrlKey && !event.shiftKey)) {
        if (key === "y" || event.shiftKey) redo(); else undo();
      } else if (!event.shiftKey && key === "v" && region.canPaste) {
        region.paste();
        setTool("Move");
        setPan(false);
      } else if (!event.shiftKey && (key === "c" || key === "x") && region.selection && layer.visible) {
        if (key === "c" && window.getSelection()?.toString()) return;
        region.copy(key === "x");
      } else if (!event.shiftKey && key === "a" && layer.visible) {
        region.selectAll();
        setTool("Selection");
        setPan(false);
      } else if (!event.shiftKey && key === "d" && region.selection) region.reset();
      else return;
    } else if (key === "delete" && region.selection && layer.visible) region.remove();
    else if (key === "h" && !event.repeat && !event.shiftKey) setPan((value) => !value);
    else if (key === "+" || key === "=" || key === "-" || key === "−") zoomBy(key === "+" || key === "=" ? .25 : -.25);
    else if (key === "[" || key === "]") {
      setBrush(brushWidths[Math.min(brushWidths.length - 1, Math.max(0, brushWidths.indexOf(brush) + (key === "]" ? 1 : -1)))]);
    } else if (!event.shiftKey && Object.hasOwn(toolKeys, key)) {
      const next = toolKeys[key as keyof typeof toolKeys];
      if (next === "Move" && (!region.selection || !layer.visible)) return;
      setTool(next);
      setPan(false);
    } else return;
    event.preventDefault();
  }

  return (
    <div className={`studio${pro ? " studio-pro" : ""}${full ? " studio-full" : ""}`} ref={studio}
      onKeyDown={pro ? studioKeyboard : undefined}
      translate="no" data-storage={storageState} data-panel={pro ? panel : undefined}>
      <div className="studio-top">
        <div className="studio-title">
          <strong><Icon name="grid" /> DRAWING DESK</strong>
          {pro && <details className="shortcut-help" ref={shortcutHelp}>
            <summary title="Keyboard shortcuts and canvas controls">Keyboard shortcuts</summary>
            <div className="shortcut-guide">
              <p>With focus inside Studio Pro, use Ctrl on Windows or Cmd on macOS.</p>
              <dl>
                {Object.entries(toolKeys).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{key.toUpperCase()}</dd></div>)}
                <div><dt>Pan</dt><dd>H</dd></div>
                <div><dt>Undo / Redo</dt><dd>Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z or Ctrl+Y</dd></div>
                <div><dt>Copy / Cut / Paste</dt><dd>Ctrl/Cmd+C / X / V</dd></div>
                <div><dt>Select All / Deselect</dt><dd>Ctrl/Cmd+A / D</dd></div>
                <div><dt>Delete selection / Cancel</dt><dd>Delete / Esc</dd></div>
                <div><dt>Zoom / Brush size</dt><dd>+ or − / [ or ]</dd></div>
                <div><dt>Move canvas cursor / Draw</dt><dd>Arrow keys / Space</dd></div>
              </dl>
            </div>
          </details>}
        </div>
        <div className="studio-group" role="group" aria-label="Canvas actions">
          <select aria-label="Canvas size" value={size} disabled={!ready || (pro && locked)} onChange={(event) => {
            if (activeGesture.current) return;
            region.reset();
            setCursor(null);
            changeSize(Number(event.target.value) as Size);
          }}>
            {sizes.map((size) => <option key={size} value={size}>{size} × {size}</option>)}
          </select>
          <button type="button" aria-pressed={grid} onClick={() => setGrid(!grid)}>Grid</button>
          <span className="history-actions">
            <CanvasAction type="button" title={pro ? "Undo (Ctrl/Cmd+Z)" : undefined} disabled={locked || !past.length} onClick={undo}>Undo</CanvasAction>
            <CanvasAction type="button" title={pro ? "Redo (Ctrl/Cmd+Shift+Z or Ctrl+Y)" : undefined} disabled={locked || !future.length} onClick={redo}>Redo</CanvasAction>
          </span>
          <button type="button" disabled={!ready || locked || !canClear} onClick={() => {
            if (stroke.current) return;
            if (pro) commit(blank(size), size, doc.revision);
            else eraseVisible(undefined, size, doc.revision);
          }}>Clear</button>
          {pro && <>
            <input aria-label="Import PNG file" hidden ref={upload} type="file" accept=".png,image/png" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void importPng(file);
            }} />
            <button type="button" disabled={!ready || locked || !layer.visible} onClick={() => upload.current?.click()}>Import PNG</button>
          </>}
          <select aria-label="Export scale" value={activeScale} disabled={!ready} onChange={(event) => {
            const scale = Number(event.target.value) as (typeof exportScales)[number];
            if (exportScales.includes(scale) && size * scale <= maxExportEdge) setExportScale(scale);
          }}>
            <option value={1}>Original — {size}×{size}</option>
            {exportScales.filter((scale) => scale !== 1).map((scale) => (
              <option key={scale} value={scale} disabled={size * scale > maxExportEdge}>{scale}x — {size * scale}×{size * scale}</option>
            ))}
          </select>
          <CanvasAction type="button" className="export" disabled={!ready} onClick={exportPng}>Export PNG</CanvasAction>
          {pro && <button type="button" aria-pressed={full} onClick={toggleFull}>{full ? "Exit fullscreen" : "Fullscreen"}</button>}
        </div>
      </div>
      <div className="studio-body">
        {pro && <section className="preview-panel" aria-label="Live Preview">
          <h3>Live Preview</h3>
          <canvas ref={preview} aria-label="Composite preview" width={size} height={size} />
        </section>}
        <div className={`studio-stage${pan ? " pan-mode" : ""}`} ref={stage}
          onPointerDown={(event) => {
            if (!pan || panStart.current || event.button !== 0) return;
            const target = event.currentTarget;
            target.setPointerCapture(event.pointerId);
            panStart.current = { id: event.pointerId, x: event.clientX, y: event.clientY,
              left: target.scrollLeft, top: target.scrollTop };
          }}
          onPointerMove={(event) => {
            const start = panStart.current;
            if (!start || start.id !== event.pointerId) return;
            event.currentTarget.scrollTo(start.left + start.x - event.clientX, start.top + start.y - event.clientY);
          }}
          onLostPointerCapture={(event) => {
            if (panStart.current?.id === event.pointerId) panStart.current = null;
          }}>
          <div className="canvas-frame" style={pro ? { "--zoom": zoom } as CSSProperties : undefined}>
            <canvas ref={canvas} width={size} height={size} tabIndex={0} aria-label="Pixel drawing canvas"
              aria-describedby="canvas-help" onPointerDown={begin} onPointerMove={move} onPointerUp={finish}
              onPointerCancel={finish} onLostPointerCapture={finish} onKeyDown={keyboard} onBlur={() => {
                const active = stroke.current;
                if (active?.id === "keyboard") endStroke(active, true);
                setCursor(null);
              }} />
            {grid && <span className="canvas-grid" style={{ backgroundSize: `${100 / size}% ${100 / size}%` }} />}
            {axes.horizontal && <span aria-hidden="true" className="mirror-guide mirror-guide-vertical" />}
            {axes.vertical && <span aria-hidden="true" className="mirror-guide mirror-guide-horizontal" />}
            {pro && region.region && <span aria-hidden="true" className="selection-outline" style={{
              left: `${region.region.x * 100 / size}%`, top: `${region.region.y * 100 / size}%`,
              width: `${region.region.width * 100 / size}%`, height: `${region.region.height * 100 / size}%`,
            }} />}
            {cursor && <span className="canvas-cursor" style={{
              left: `${cursor.x * 100 / size}%`, top: `${cursor.y * 100 / size}%`,
              width: `${100 / size}%`, height: `${100 / size}%`,
            }} />}
          </div>
        </div>
        <div className="studio-controls">
          {pro && <div className="studio-group panel-switch" role="group" aria-label="Studio panels">
            {(["Tools", "Draw", "Layers", "Preview"] as const).map((item) =>
              <button key={item} type="button" aria-pressed={panel === item} onClick={() => setPanel(item)}>{item}</button>)}
          </div>}
          <div className="tool-panel">
          <h3>Tools</h3>
          <div className="studio-group tool-group" role="group" aria-label="Drawing tools">
            {(pro ? tools : tools.slice(0, 3)).map(([item, icon]) => <CanvasAction key={item} type="button" aria-pressed={tool === item}
              title={pro ? toolTitles[item] : undefined} disabled={pro && locked}
              onClick={() => { setTool(item); setPan(false); }}><Icon name={icon} /> {item}</CanvasAction>)}
          </div>
          {pro && <div className="studio-settings">
            <label htmlFor="brush-size">Brush size</label>
            <select id="brush-size" title="Brush size ([ or ])" value={brush} onChange={(event) => setBrush(Number(event.target.value))}>
              {brushWidths.map((width) => <option key={width} value={width}>{width} px</option>)}
            </select>
          </div>}
          <h3>Palette</h3>
          <div className="swatches" role="group" aria-label="Color palette">
            {palette.map(([name, hex]) => <button key={hex} type="button" className="swatch"
              aria-label={name} title={name} aria-pressed={color === fromHex(hex)}
              onClick={() => { setColor(fromHex(hex)); if (tool === "Eraser" || tool === "Eyedropper") setTool("Pencil"); }}>
              <span style={{ backgroundColor: hex }} />
            </button>)}
          </div>
          {pro && <>
            <label className="color-control"><span>Custom color</span><input type="color" value={toHex(color)}
              onInput={(event) => {
                setColor(fromHex(event.currentTarget.value));
                if (tool === "Eraser" || tool === "Eyedropper") setTool("Pencil");
              }} />
            </label>
            <div className="studio-group zoom-controls" role="group" aria-label="Zoom controls">
              <TouchButton type="button" aria-label="Zoom out" title="Zoom out (−)" disabled={zoom === .5} onClick={() => zoomBy(-.25)}>−</TouchButton>
              <button type="button" aria-label="Reset zoom" onClick={() => { setZoom(1); stage.current?.scrollTo(0, 0); }}>{Math.round(zoom * 100)}%</button>
              <TouchButton type="button" aria-label="Zoom in" title="Zoom in (+)" disabled={zoom === 3} onClick={() => zoomBy(.25)}>+</TouchButton>
              <TouchButton type="button" aria-pressed={pan} title="Pan (H)" disabled={locked} onClick={() => setPan(!pan)}>Pan</TouchButton>
            </div>
          </>}
          </div>
          {pro && <section className="advanced-drawing" aria-label="Advanced drawing">
            <h3>Shapes</h3>
            <div className="studio-group" role="group" aria-label="Shape tools">
              {shapeTools.map((shape) => <TouchButton key={shape} type="button" title={toolTitles[shape]} disabled={locked} aria-pressed={tool === shape}
                onClick={() => { setTool(shape); setPan(false); }}>{shape}</TouchButton>)}
            </div>
            <label className="studio-settings"><span>Mirror</span>
              <select aria-label="Mirror Drawing" disabled={locked} value={mirror}
                onChange={(event) => { setMirror(event.target.value as MirrorMode); setPan(false); }}>
                {mirrorModes.map(([mode, label]) => <option key={mode} value={mode}>{label}</option>)}
              </select>
            </label>
            {isShape(tool) && <p className="drawing-tip">Drag to draw, or set both ends with Space. Esc cancels.</p>}
            <div className="draw-disclosures">
              <details className="selection-tools">
                <summary>Selection &amp; Move</summary>
                <div className="studio-group" role="group" aria-label="Selection tools">
                  {(["Selection", "Move"] as const).map((item) => (
                    <TouchButton key={item} type="button" title={toolTitles[item]} aria-pressed={tool === item}
                      disabled={!ready || locked || (item === "Move" && (!region.selection || !layer.visible))}
                      onClick={() => { setTool(item); setPan(false); }}>{item}</TouchButton>
                  ))}
                  <TouchButton type="button" disabled={!ready || locked || !region.selection || !layer.visible}
                    title="Copy (Ctrl/Cmd+C)" onClick={() => region.copy(false)}>Copy</TouchButton>
                  <TouchButton type="button" disabled={!ready || locked || !region.selection || !layer.visible}
                    title="Cut (Ctrl/Cmd+X)" onClick={() => region.copy(true)}>Cut</TouchButton>
                  <TouchButton type="button" disabled={!ready || locked || !region.canPaste}
                    title="Paste (Ctrl/Cmd+V)" onClick={() => { region.paste(); setTool("Move"); setPan(false); }}>Paste</TouchButton>
                  <TouchButton type="button" disabled={!ready || locked || !region.selection || !layer.visible}
                    title="Delete selection (Delete)" onClick={region.remove}>Delete</TouchButton>
                  <TouchButton type="button" title="Deselect (Ctrl/Cmd+D)" disabled={locked || !region.selection} onClick={region.reset}>Deselect</TouchButton>
                  {region.pending && <>
                    <TouchButton type="button" disabled={busy} onClick={region.confirmPaste}>Confirm Paste</TouchButton>
                    <TouchButton type="button" onClick={() => { region.cancel(); }}>Cancel Paste</TouchButton>
                  </>}
                </div>
              </details>
              <details className="selection-tools transform-tools">
                <summary>Transform</summary>
                <p className="drawing-tip" aria-live="polite">
                  {region.selection ? "Scope: Selection" : "Scope: Active layer"}
                </p>
                <div className="studio-group" role="group" aria-label="Transform tools">
                  {transforms.map(([operation, label, icon, tooltip]) => (
                    <TouchButton key={operation} type="button" title={tooltip} disabled={!ready || locked || !layer.visible}
                      onClick={() => {
                        if (activeGesture.current) return;
                        const message = region.transform(operation);
                        if (message) setNotice(message);
                      }}><Icon name={icon} /> {label}</TouchButton>
                  ))}
                </div>
              </details>
            </div>
          </section>}
          {pro && <LayersPanel key={doc.id} doc={doc} disabled={!ready || locked} apply={applyLayer} />}
        </div>
      </div>
      <div className="studio-bottom">
        <span id="canvas-help">Draw with touch or mouse. Use arrow keys and Space on the canvas.</span>
        <span className="storage-status" aria-live="polite">{storageLabels[storageState]}</span>
        <span role="status">
          <span>{storageNotice || (!layer.visible && !eraseAllVisible ? `${layer.name} is hidden. Show it in Studio Pro to edit.` : notice)}</span>
          {!pro && ready && (layer.visible || eraseAllVisible) && <small className="active-layer-status">
            {eraseAllVisible ? "Erasing: visible layers" : `Editing: ${layer.name}`}
          </small>}
        </span>
      </div>
    </div>
  );
}
