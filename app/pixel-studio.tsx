"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import {
  blank, canvasPoint, decodePng, draftPrefix, drawLine, flood, fromHex, history, loadDrafts, newDrafts,
  paint, palette, readPixels, sizeKey, sizes, stamp, toHex,
  type Pixels, type Point, type Size,
} from "./studio/pixel-data";
import { Icon } from "./icons";

const tools = [
  ["Pencil", "pencil"], ["Eraser", "eraser"], ["Fill", "fill"], ["Eyedropper", "dropper"],
] as const;
type Tool = (typeof tools)[number][0];

export default function PixelStudio({ pro = false }: { pro?: boolean }) {
  const [drafts, setDrafts] = useState(newDrafts);
  const [size, setSize] = useState<Size>(16);
  const [tool, setTool] = useState<Tool>("Pencil");
  const [color, setColor] = useState(fromHex("#F7931A"));
  const [brush, setBrush] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [grid, setGrid] = useState(true);
  const [pan, setPan] = useState(false);
  const [ready, setReady] = useState(false);
  const [full, setFull] = useState(false);
  const [notice, setNotice] = useState("");
  const [cursor, setCursor] = useState<Point | null>(null);
  const studio = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const zoomAnchor = useRef<Point | null>(null);
  const upload = useRef<HTMLInputElement>(null);
  const importSequence = useRef(0);
  const panStart = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const saved = useRef<Partial<Record<Size, Pixels>>>({});
  const stroke = useRef<{ id: number; pixels: Pixels; last: Point; value: number; brush: number } | null>(null);
  const { current, past, future } = drafts[size];

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const loaded = loadDrafts(localStorage);
        for (const dimension of sizes) saved.current[dimension] = loaded.drafts[dimension].current;
        setDrafts(loaded.drafts);
        setSize(loaded.size);
        studio.current?.setAttribute("data-storage", "saved");
      } catch {
        studio.current?.setAttribute("data-storage", "unavailable");
      }
      setReady(true);
    });
    function sync(event: StorageEvent) {
      if (!event.key?.startsWith(draftPrefix) || stroke.current) return;
      const dimension = Number(event.key.slice(draftPrefix.length)) as Size;
      if (!sizes.includes(dimension)) return;
      const pixels = readPixels(event.newValue, dimension);
      if (!pixels) return;
      saved.current[dimension] = pixels;
      setDrafts((old) => ({ ...old, [dimension]: history(pixels) }));
    }
    window.addEventListener("storage", sync);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("storage", sync); };
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(sizeKey, String(size));
      for (const dimension of sizes) {
        const pixels = drafts[dimension].current;
        if (saved.current[dimension] === pixels) continue;
        localStorage.setItem(draftPrefix + dimension, JSON.stringify(pixels));
        saved.current[dimension] = pixels;
      }
      studio.current?.setAttribute("data-storage", "saved");
    } catch {
      studio.current?.setAttribute("data-storage", "unavailable");
    }
  }, [drafts, size, ready]);

  useEffect(() => {
    if (canvas.current) paint(canvas.current, current, size);
  }, [current, size]);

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

  function commit(pixels: Pixels, dimension = size) {
    setDrafts((old) => {
      const draft = old[dimension];
      if (pixels.every((pixel, index) => pixel === draft.current[index])) return old;
      return { ...old, [dimension]: { current: pixels, past: [...draft.past.slice(-39), draft.current], future: [] } };
    });
  }

  function undo() {
    if (stroke.current) return;
    setDrafts((old) => {
      const draft = old[size];
      const previous = draft.past.at(-1);
      if (!previous) return old;
      return { ...old, [size]: { current: previous, past: draft.past.slice(0, -1), future: [draft.current, ...draft.future] } };
    });
  }

  function redo() {
    if (stroke.current) return;
    setDrafts((old) => {
      const draft = old[size];
      const next = draft.future[0];
      if (!next) return old;
      return { ...old, [size]: { current: next, past: [...draft.past, draft.current], future: draft.future.slice(1) } };
    });
  }

  function point(event: PointerEvent<HTMLCanvasElement>): Point {
    return canvasPoint(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect(), size);
  }

  function applySingle(cell: Point) {
    if (tool === "Eyedropper") {
      const sampled = current[cell.y * size + cell.x];
      if (sampled) {
        setColor(sampled);
        setTool("Pencil");
        setNotice(`Sampled ${toHex(sampled)}.`);
      } else setNotice("This pixel is transparent.");
      return;
    }
    if (tool === "Fill") {
      commit(flood(current, size, cell, color));
      return;
    }
    const pixels = current.slice();
    stamp(pixels, size, cell.x, cell.y, tool === "Eraser" ? 0 : color, brush);
    commit(pixels);
  }

  function begin(event: PointerEvent<HTMLCanvasElement>) {
    if (!ready || pan || stroke.current || event.button !== 0) return;
    const cell = point(event);
    setCursor(null);
    if (tool === "Fill" || tool === "Eyedropper") { applySingle(cell); return; }
    event.currentTarget.setPointerCapture(event.pointerId);
    const pixels = current.slice();
    const value = tool === "Eraser" ? 0 : color;
    stroke.current = { id: event.pointerId, pixels, last: cell, value, brush };
    stamp(pixels, size, cell.x, cell.y, value, brush);
    paint(event.currentTarget, pixels, size);
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const active = stroke.current;
    if (!active || active.id !== event.pointerId) return;
    const cell = point(event);
    if (cell.x === active.last.x && cell.y === active.last.y) return;
    drawLine(active.pixels, size, active.last, cell, active.value, active.brush);
    active.last = cell;
    paint(event.currentTarget, active.pixels, size);
  }

  function finish(event: PointerEvent<HTMLCanvasElement>) {
    const active = stroke.current;
    if (!active || active.id !== event.pointerId) return;
    if (event.type === "pointerup") move(event);
    stroke.current = null;
    commit(active.pixels);
  }

  function keyboard(event: KeyboardEvent<HTMLCanvasElement>) {
    if (!ready || stroke.current) return;
    const position = cursor ?? { x: 0, y: 0 };
    const directions: Record<string, Point> = {
      ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
    };
    const direction = directions[event.key];
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) redo(); else undo();
    } else if (direction) {
      event.preventDefault();
      const limit = (n: number) => Math.min(size - 1, Math.max(0, n));
      setCursor({ x: limit(position.x + direction.x), y: limit(position.y + direction.y) });
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      setCursor(position);
      applySingle(position);
    }
  }

  async function importPng(file: File) {
    const sequence = ++importSequence.current;
    try {
      const pixels = await decodePng(file, size);
      if (sequence !== importSequence.current) return;
      if (stroke.current) { setNotice("Finish drawing before importing."); return; }
      commit(pixels, size);
      setNotice(`PNG imported into the ${size} × ${size} canvas. Undo restores the previous draft.`);
    } catch {
      if (sequence === importSequence.current) setNotice("Could not import the image. Choose a valid PNG file.");
    }
  }

  function exportPng() {
    const output = document.createElement("canvas");
    output.width = output.height = size;
    paint(output, current, size);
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
    <div className={`studio${pro ? " studio-pro" : ""}${full ? " studio-full" : ""}`} ref={studio}>
      <div className="studio-top">
        <strong><Icon name="grid" /> DRAWING DESK</strong>
        <div className="studio-group" role="group" aria-label="Canvas actions">
          <select aria-label="Canvas size" value={size} disabled={!ready} onChange={(event) => {
            if (stroke.current) return;
            setCursor(null);
            setSize(Number(event.target.value) as Size);
          }}>
            {sizes.map((size) => <option key={size} value={size}>{size} × {size}</option>)}
          </select>
          <button type="button" aria-pressed={grid} onClick={() => setGrid(!grid)}>Grid</button>
          <button type="button" disabled={!past.length} onClick={undo}>Undo</button>
          <button type="button" disabled={!future.length} onClick={redo}>Redo</button>
          <button type="button" disabled={!ready || !current.some(Boolean)} onClick={() => {
            if (!stroke.current) commit(blank(size));
          }}>Clear</button>
          {pro && <>
            <input aria-label="Import PNG file" hidden ref={upload} type="file" accept=".png,image/png" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void importPng(file);
            }} />
            <button type="button" disabled={!ready} onClick={() => upload.current?.click()}>Import PNG</button>
          </>}
          <button type="button" className="export" disabled={!ready} onClick={exportPng}>Export PNG</button>
          {pro && <button type="button" aria-pressed={full} onClick={toggleFull}>{full ? "Exit fullscreen" : "Fullscreen"}</button>}
        </div>
      </div>
      <div className="studio-body">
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
              onPointerCancel={finish} onLostPointerCapture={finish} onKeyDown={keyboard} onBlur={() => setCursor(null)} />
            {grid && <span className="canvas-grid" style={{ backgroundSize: `${100 / size}% ${100 / size}%` }} />}
            {cursor && <span className="canvas-cursor" style={{
              left: `${cursor.x * 100 / size}%`, top: `${cursor.y * 100 / size}%`,
              width: `${100 / size}%`, height: `${100 / size}%`,
            }} />}
          </div>
        </div>
        <div className="studio-controls">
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
      </div>
      <div className="studio-bottom">
        <span id="canvas-help">Draw with touch or mouse. Use arrow keys and Space on the canvas.</span>
        <span className="storage-status" />
        <span role="status">{notice}</span>
      </div>
    </div>
  );
}
