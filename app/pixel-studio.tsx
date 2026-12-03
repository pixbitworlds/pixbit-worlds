"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

const sizes = [16, 32, 64] as const;
type Size = (typeof sizes)[number];
type Pixels = number[];
type Point = { x: number; y: number };
type Tool = "Pencil" | "Eraser" | "Fill";
type History = { past: Pixels[]; current: Pixels; future: Pixels[] };
type Drafts = Record<Size, History>;

const storageKey = "pixbit-worlds:studio:v1";
const palette = [
  ["Bitcoin orange", "#F7931A"], ["Gold", "#FFD073"], ["Ivory", "#FFF0C9"], ["White", "#FFFFFF"],
  ["Ember", "#C7552D"], ["Brick", "#713440"], ["Violet", "#664F90"], ["Black", "#000000"],
  ["Mint", "#81C49A"], ["Teal", "#357D85"], ["Ice blue", "#83CEE9"], ["Slate", "#464D67"],
];
const tools: Tool[] = ["Pencil", "Eraser", "Fill"];

function blank(size: Size): Pixels {
  return Array<number>(size * size).fill(0);
}

function sample(): Pixels {
  const sprite = [
    "................", "......3333......", "....33111133....", "...3111111113...",
    "...3111111113...", "..311222222113..", "..312AAWAWA213..", "..312AAWAWA213..",
    "..312AAAAAA213..", "...3122222213...", "...3311111333...", "....3133313.....",
    ".....31113......", ".....33.33......", "................", "................",
  ];
  const colors: Record<string, number> = { "1": 1, "2": 5, "3": 3, A: 10, W: 4 };
  return sprite.join("").split("").map((symbol) => colors[symbol] ?? 0);
}

function history(current: Pixels): History {
  return { current, past: [], future: [] };
}

function newDrafts(): Drafts {
  return { 16: history(sample()), 32: history(blank(32)), 64: history(blank(64)) };
}

function validPixels(value: unknown, size: Size): value is Pixels {
  return Array.isArray(value) && value.length === size * size &&
    value.every((pixel) => Number.isInteger(pixel) && pixel >= 0 && pixel <= palette.length);
}

function drawLine(pixels: Pixels, size: Size, from: Point, to: Point, value: number) {
  let { x, y } = from;
  const dx = Math.abs(to.x - x);
  const dy = -Math.abs(to.y - y);
  const stepX = x < to.x ? 1 : -1;
  const stepY = y < to.y ? 1 : -1;
  let error = dx + dy;
  while (true) {
    pixels[y * size + x] = value;
    if (x === to.x && y === to.y) return;
    const twice = 2 * error;
    if (twice >= dy) { error += dy; x += stepX; }
    if (twice <= dx) { error += dx; y += stepY; }
  }
}

function flood(source: Pixels, size: Size, point: Point, value: number): Pixels {
  const start = point.y * size + point.x;
  const original = source[start];
  if (original === value) return source;
  const pixels = source.slice();
  const pending = [start];
  pixels[start] = value;
  while (pending.length) {
    const index = pending.pop()!;
    const column = index % size;
    for (const next of [
      column > 0 ? index - 1 : -1, column < size - 1 ? index + 1 : -1,
      index - size, index + size,
    ]) {
      if (pixels[next] !== original) continue;
      pixels[next] = value;
      pending.push(next);
    }
  }
  return pixels;
}

function paint(canvas: HTMLCanvasElement, pixels: Pixels, size: Size) {
  const context = canvas.getContext("2d");
  if (!context) return;
  context.clearRect(0, 0, size, size);
  pixels.forEach((value, index) => {
    if (!value) return;
    context.fillStyle = palette[value - 1][1];
    context.fillRect(index % size, Math.floor(index / size), 1, 1);
  });
}

export default function PixelStudio() {
  const [drafts, setDrafts] = useState(newDrafts);
  const [size, setSize] = useState<Size>(16);
  const [tool, setTool] = useState<Tool>("Pencil");
  const [color, setColor] = useState(1);
  const [grid, setGrid] = useState(true);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [cursor, setCursor] = useState<Point | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<{ id: number; pixels: Pixels; last: Point; value: number } | null>(null);
  const { current, past, future } = drafts[size];

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const saved = JSON.parse(raw);
          const restored = newDrafts();
          for (const size of sizes) {
            const pixels = saved?.pixels?.[size];
            if (validPixels(pixels, size)) restored[size] = history(pixels);
          }
          setDrafts(restored);
          if (sizes.includes(saved?.size)) setSize(saved.size);
        }
      } catch {
        // A corrupt or unavailable draft leaves the starter art in place.
      }
      setReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        size, pixels: Object.fromEntries(sizes.map((dimension) => [dimension, drafts[dimension].current])),
      }));
      canvas.current?.parentElement?.closest(".studio")?.setAttribute("data-storage", "saved");
    } catch {
      canvas.current?.parentElement?.closest(".studio")?.setAttribute("data-storage", "unavailable");
    }
  }, [drafts, size, ready]);

  useEffect(() => {
    if (canvas.current) paint(canvas.current, current, size);
  }, [current, size]);

  function commit(pixels: Pixels) {
    setDrafts((old) => {
      const draft = old[size];
      if (pixels.every((pixel, index) => pixel === draft.current[index])) return old;
      return { ...old, [size]: { current: pixels, past: [...draft.past.slice(-39), draft.current], future: [] } };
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
    const rect = event.currentTarget.getBoundingClientRect();
    const cell = (offset: number, length: number) => Math.min(size - 1, Math.max(0, Math.floor(offset / length * size)));
    return { x: cell(event.clientX - rect.left, rect.width), y: cell(event.clientY - rect.top, rect.height) };
  }

  function begin(event: PointerEvent<HTMLCanvasElement>) {
    if (!ready || stroke.current || event.button !== 0) return;
    const cell = point(event);
    setCursor(null);
    if (tool === "Fill") {
      commit(flood(current, size, cell, color));
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const pixels = current.slice();
    const value = tool === "Eraser" ? 0 : color;
    stroke.current = { id: event.pointerId, pixels, last: cell, value };
    drawLine(pixels, size, cell, cell, value);
    paint(event.currentTarget, pixels, size);
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const active = stroke.current;
    if (!active || active.id !== event.pointerId) return;
    const cell = point(event);
    drawLine(active.pixels, size, active.last, cell, active.value);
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
    if (direction) {
      event.preventDefault();
      const limit = (n: number) => Math.min(size - 1, Math.max(0, n));
      setCursor({ x: limit(position.x + direction.x), y: limit(position.y + direction.y) });
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      setCursor(position);
      if (tool === "Fill") {
        commit(flood(current, size, position, color));
        return;
      }
      const pixels = current.slice();
      pixels[position.y * size + position.x] = tool === "Eraser" ? 0 : color;
      commit(pixels);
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

  return (
    <div className="studio">
      <div className="studio-top">
        <strong><span className="accent" aria-hidden="true">▦</span> DRAWING DESK</strong>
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
          <button type="button" className="export" disabled={!ready} onClick={exportPng}>Export PNG</button>
        </div>
      </div>
      <div className="studio-body">
        <div className="studio-stage">
          <div className="canvas-frame">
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
          <div className="studio-group" role="group" aria-label="Drawing tools">
            {tools.map((item) => <button key={item} type="button" aria-pressed={tool === item}
              onClick={() => setTool(item)}>{item}</button>)}
          </div>
          <h3>Palette</h3>
          <div className="swatches" role="group" aria-label="Color palette">
            {palette.map(([name, hex], index) => <button key={hex} type="button" className="swatch"
              aria-label={name} title={name} aria-pressed={color === index + 1}
              onClick={() => { setColor(index + 1); if (tool === "Eraser") setTool("Pencil"); }}>
              <span style={{ backgroundColor: hex }} />
            </button>)}
          </div>
        </div>
      </div>
      <div className="studio-bottom">
        <span id="canvas-help">Draw with touch or mouse. Use arrow keys and Space on the canvas.</span>
        <span role="status">{notice}<span className="storage-status" /></span>
      </div>
    </div>
  );
}
