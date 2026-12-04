"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import {
  blank, canvasPoint, decodePng, flood, fromHex,
  paint, palette, sizes, stamp, toHex,
  type Pixels, type Point, type Size,
} from "./studio/pixel-data";
import { Icon } from "./icons";
import { activePixels } from "./studio/document";
import { useStudioDrafts } from "./studio/use-studio-drafts";
import { composite } from "./studio/layers";
import { LayersPanel } from "./studio/layers-panel";
import { drawShape, isShape, mirrorAxes, mirrorModes, shapeTools, strokeLine, type MirrorMode, type ShapeTool } from "./studio/drawing-tools";

const tools = [
  ["Pencil", "pencil"], ["Eraser", "eraser"], ["Fill", "fill"], ["Eyedropper", "dropper"],
] as const;
type Tool = (typeof tools)[number][0] | ShapeTool;
type Stroke = {
  id: number | "keyboard"; pixels: Pixels; last: Point; value: number; brush: number;
  revision: number; allVisible: boolean; mirror: MirrorMode; shape?: ShapeTool; origin: Point;
};

export default function PixelStudio({ pro = false }: { pro?: boolean }) {
  const [tool, setTool] = useState<Tool>("Pencil");
  const [mirror, setMirror] = useState<MirrorMode>("off");
  const [color, setColor] = useState(fromHex("#F7931A"));
  const [brush, setBrush] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [grid, setGrid] = useState(true);
  const [pan, setPan] = useState(false);
  const [full, setFull] = useState(false);
  const [notice, setNotice] = useState("");
  const [cursor, setCursor] = useState<Point | null>(null);
  const [panel, setPanel] = useState<"Tools" | "Draw" | "Layers" | "Preview">("Tools");
  const [drawing, setDrawing] = useState(false);
  const studio = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const paintFrame = useRef<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const zoomAnchor = useRef<Point | null>(null);
  const upload = useRef<HTMLInputElement>(null);
  const importSequence = useRef(0);
  const panStart = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const stroke = useRef<Stroke | null>(null);
  const { size, ready, draft, storageState, storageNotice, changeSize, commit, undo, redo, applyLayer, eraseVisible } = useStudioDrafts(stroke);
  const { current: doc, past, future } = draft;
  const current = activePixels(doc);
  const layer = doc.layers.find((item) => item.id === doc.activeLayerId)!;
  const image = useMemo(() => composite(doc), [doc]);
  const eraseAllVisible = !pro && tool === "Eraser";
  const mirrorMode = pro && (tool === "Pencil" || tool === "Eraser") ? mirror : "off";
  const axes = mirrorAxes(mirrorMode);
  const canClear = pro
    ? layer.visible && current.some(Boolean)
    : doc.layers.some((item) => item.visible && item.pixels.some(Boolean));

  useEffect(() => {
    if (canvas.current) paint(canvas.current, image, size);
    const thumbnail = preview.current;
    const showThumbnail = () => {
      if (thumbnail?.offsetWidth && !stroke.current) paint(thumbnail, image, size);
    };
    const observer = thumbnail && new ResizeObserver(showThumbnail);
    if (thumbnail) observer?.observe(thumbnail);
    return () => {
      observer?.disconnect();
      if (paintFrame.current !== null) cancelAnimationFrame(paintFrame.current);
      paintFrame.current = null;
    };
  }, [image, size]);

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
    if (tool === "Fill" || tool === "Eyedropper") { applySingle(cell); return; }
    if (!layer.visible && !eraseAllVisible) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    startStroke(event.pointerId, cell);
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const active = stroke.current;
    if (!active || active.id !== event.pointerId) return;
    const cell = point(event);
    if (cell.x === active.last.x && cell.y === active.last.y) return;
    updateStroke(active, cell);
  }

  function finish(event: PointerEvent<HTMLCanvasElement>) {
    const active = stroke.current;
    if (!active || active.id !== event.pointerId) return;
    if (event.type === "pointerup") move(event);
    endStroke(active, !!active.shape && event.type !== "pointerup");
  }

  function keyboard(event: KeyboardEvent<HTMLCanvasElement>) {
    if (!ready) return;
    const active = stroke.current;
    if (active && event.key === "Escape" && active.shape) {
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
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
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
    if (!layer.visible || stroke.current) return;
    const sequence = ++importSequence.current;
    try {
      const pixels = await decodePng(file, size);
      if (sequence !== importSequence.current) return;
      if (stroke.current) { setNotice("Finish drawing before importing."); return; }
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
    const output = document.createElement("canvas");
    output.width = output.height = size;
    paint(output, image, size);
    output.toBlob((blob) => {
      if (!blob) { setNotice("PNG export failed."); return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `pixbit-${size}x${size}.png`;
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
    if (next === zoom || stroke.current || !area || !image) return;
    const viewport = area.getBoundingClientRect();
    zoomAnchor.current = {
      x: (viewport.left + area.clientWidth / 2 - image.left) / image.width,
      y: (viewport.top + area.clientHeight / 2 - image.top) / image.height,
    };
    setZoom(next);
  }

  return (
    <div className={`studio${pro ? " studio-pro" : ""}${full ? " studio-full" : ""}`} ref={studio}
      translate="no" data-storage={storageState} data-panel={pro ? panel : undefined}>
      <div className="studio-top">
        <strong><Icon name="grid" /> DRAWING DESK</strong>
        <div className="studio-group" role="group" aria-label="Canvas actions">
          <select aria-label="Canvas size" value={size} disabled={!ready} onChange={(event) => {
            if (stroke.current) return;
            setCursor(null);
            changeSize(Number(event.target.value) as Size);
          }}>
            {sizes.map((size) => <option key={size} value={size}>{size} × {size}</option>)}
          </select>
          <button type="button" aria-pressed={grid} onClick={() => setGrid(!grid)}>Grid</button>
          <button type="button" disabled={drawing || !past.length} onClick={undo}>Undo</button>
          <button type="button" disabled={drawing || !future.length} onClick={redo}>Redo</button>
          <button type="button" disabled={!ready || drawing || !canClear} onClick={() => {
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
            <button type="button" disabled={!ready || drawing || !layer.visible} onClick={() => upload.current?.click()}>Import PNG</button>
          </>}
          <button type="button" className="export" disabled={!ready} onClick={exportPng}>Export PNG</button>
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
            if (!pan || event.pointerType !== "mouse" || event.button !== 0) return;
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
            {(pro ? tools : tools.slice(0, 3)).map(([item, icon]) => <button key={item} type="button" aria-pressed={tool === item}
              onClick={() => { setTool(item); setPan(false); }}><Icon name={icon} /> {item}</button>)}
          </div>
          {pro && <div className="studio-settings">
            <label htmlFor="brush-size">Brush size</label>
            <select id="brush-size" value={brush} onChange={(event) => setBrush(Number(event.target.value))}>
              {[1, 2, 3, 4, 6, 8].map((width) => <option key={width} value={width}>{width} px</option>)}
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
              <button type="button" aria-label="Zoom out" disabled={zoom === .5} onClick={() => zoomBy(-.25)}>−</button>
              <button type="button" aria-label="Reset zoom" onClick={() => { setZoom(1); stage.current?.scrollTo(0, 0); }}>{Math.round(zoom * 100)}%</button>
              <button type="button" aria-label="Zoom in" disabled={zoom === 3} onClick={() => zoomBy(.25)}>+</button>
              <button type="button" aria-pressed={pan} onClick={() => setPan(!pan)}>Pan</button>
            </div>
          </>}
          </div>
          {pro && <section className="advanced-drawing" aria-label="Advanced drawing">
            <h3>Shapes</h3>
            <div className="studio-group" role="group" aria-label="Shape tools">
              {shapeTools.map((shape) => <button key={shape} type="button" disabled={drawing} aria-pressed={tool === shape}
                onClick={() => { setTool(shape); setPan(false); }}>{shape}</button>)}
            </div>
            <label className="studio-settings"><span>Mirror</span>
              <select aria-label="Mirror Drawing" disabled={drawing} value={mirror}
                onChange={(event) => { setMirror(event.target.value as MirrorMode); setPan(false); }}>
                {mirrorModes.map(([mode, label]) => <option key={mode} value={mode}>{label}</option>)}
              </select>
            </label>
            {isShape(tool) && <p className="drawing-tip">Drag to draw, or set both ends with Space. Esc cancels.</p>}
          </section>}
          {pro && <LayersPanel key={doc.id} doc={doc} disabled={!ready || drawing} apply={applyLayer} />}
        </div>
      </div>
      <div className="studio-bottom">
        <span id="canvas-help">Draw with touch or mouse. Use arrow keys and Space on the canvas.</span>
        <span className="storage-status" />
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
