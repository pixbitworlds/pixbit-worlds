"use client";

import { useCallback, useEffect, useRef, type PointerEvent } from "react";
import { drawGalaxy, makeSky, type View } from "./draw";
import { galaxyFit, initialCamera, orbitPoint, zoomLimit, type Planet } from "./geometry";

type Point = { x: number; y: number };

export function GalaxyCanvas({ view, onPick, cameraRef, invalidateRef, angle }: {
  view: Omit<View, "camera">;
  onPick: (id: string) => void;
  cameraRef: React.RefObject<View["camera"]>;
  invalidateRef: React.RefObject<() => void>;
  angle: React.RefObject<number>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(view);
  const pointers = useRef(new Map<number, Point>());
  const origin = useRef<Point | null>(null);

  useEffect(() => { latest.current = view; invalidateRef.current(); }, [view, invalidateRef]);

  const zoomAt = useCallback((multiplier: number, offsetX = 0, offsetY = 0) => {
    const camera = cameraRef.current;
    const zoom = zoomLimit(camera.zoom * multiplier);
    const factor = zoom / camera.zoom;
    cameraRef.current = { zoom, x: offsetX + (camera.x - offsetX) * factor, y: offsetY + (camera.y - offsetY) * factor };
    invalidateRef.current();
  }, [cameraRef, invalidateRef]);

  useEffect(() => {
    const node = canvas.current!;
    const ctx = node.getContext("2d");
    if (!ctx) return;
    const sprites = new Map<string, HTMLCanvasElement>();
    const logos = new Map<string, HTMLImageElement>();
    let active = true;
    let inView = true;
    let frame = 0, last = 0, timer = 0;
    let sky: HTMLCanvasElement | undefined;
    let skyWidth = 0, skyHeight = 0;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    function request() {
      window.clearTimeout(timer);
      if (active && inView && !frame && !document.hidden) frame = requestAnimationFrame(render);
    }
    function logo(url: string) {
      const saved = logos.get(url);
      if (saved) return saved.complete && saved.naturalWidth ? saved : undefined;
      // Bound logo downloads per canvas. The details panel can still show any selected logo.
      if (logos.size >= 36) return;
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.referrerPolicy = "no-referrer";
      image.onload = request;
      logos.set(url, image);
      image.src = url;
    }
    function render(time: number) {
      frame = 0;
      if (!active || !inView || document.hidden) return;
      if (latest.current.auto && !motion.matches) {
        if (last) angle.current += Math.min(time - last, 40) * .000075;
        last = time;
      } else last = 0;
      const width = node.clientWidth, height = node.clientHeight;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      if (width && height) {
        const scaledWidth = Math.round(width * ratio), scaledHeight = Math.round(height * ratio);
        if (node.width !== scaledWidth || node.height !== scaledHeight) {
          node.width = scaledWidth;
          node.height = scaledHeight;
        }
        if (!sky || width !== skyWidth || height !== skyHeight) {
          sky = makeSky(width, height);
          skyWidth = width;
          skyHeight = height;
        }
        const phase = motion.matches ? 0 : Math.floor(time / 105) % 16;
        drawGalaxy(ctx!, width, height, ratio, angle.current, phase, { ...latest.current, camera: cameraRef.current }, sky, sprites, logo);
      }
      if (!motion.matches) {
        if (latest.current.auto) request();
        else if (latest.current.global && latest.current.planets[0]?.coin.id === "bitcoin") {
          const sun = latest.current.planets[0];
          const { x, y, zoom } = cameraRef.current;
          const halo = sun.radius * 1.5 * galaxyFit(width, height, latest.current.portrait) * zoom;
          if (Math.abs(x) <= width / 2 + halo && Math.abs(y) <= height / 2 + halo) timer = window.setTimeout(request, 105);
        }
      }
    }
    const visibility = () => {
      last = 0;
      if (document.hidden || !inView) { cancelAnimationFrame(frame); window.clearTimeout(timer); frame = 0; }
      else request();
    };
    const wheel = (event: WheelEvent) => {
      if (document.activeElement !== node) return;
      event.preventDefault();
      const bounds = node.getBoundingClientRect();
      zoomAt(Math.exp(-event.deltaY * .0015), event.clientX - bounds.left - bounds.width / 2, event.clientY - bounds.top - bounds.height / 2);
    };
    invalidateRef.current = request;
    const resize = new ResizeObserver(request);
    resize.observe(node);
    const intersections = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      visibility();
    });
    intersections.observe(node);
    node.addEventListener("wheel", wheel, { passive: false });
    document.addEventListener("visibilitychange", visibility);
    motion.addEventListener("change", visibility);
    request();
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      resize.disconnect();
      intersections.disconnect();
      node.removeEventListener("wheel", wheel);
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", visibility);
      logos.forEach((image) => { image.onload = null; });
      invalidateRef.current = () => {};
    };
  }, [angle, cameraRef, invalidateRef, zoomAt]);

  function drag(event: PointerEvent<HTMLCanvasElement>) {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const point = { x: event.clientX, y: event.clientY };
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, point);
    if (other || (origin.current && Math.hypot(point.x - origin.current.x, point.y - origin.current.y) > 4)) origin.current = null;
    if (origin.current) return;
    const factor = other ? .5 : 1;
    cameraRef.current.x += (point.x - previous.x) * factor;
    cameraRef.current.y += (point.y - previous.y) * factor;
    if (other) {
      const prior = Math.hypot(other.x - previous.x, other.y - previous.y);
      if (prior > 0) {
        const rect = event.currentTarget.getBoundingClientRect();
        zoomAt(Math.hypot(other.x - point.x, other.y - point.y) / prior,
          (other.x + point.x) / 2 - rect.left - rect.width / 2, (other.y + point.y) / 2 - rect.top - rect.height / 2);
      }
    }
    invalidateRef.current();
  }

  function release(event: PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(event.pointerId);
    if (!origin.current || pointers.current.size || event.type !== "pointerup") {
      origin.current = null;
      return;
    }
    origin.current = null;
    const rect = event.currentTarget.getBoundingClientRect();
    const { zoom, x, y } = cameraRef.current;
    const scale = galaxyFit(rect.width, rect.height, view.portrait) * zoom;
    const point = orbitPoint((event.clientX - rect.left - rect.width / 2 - x) / scale,
      (event.clientY - rect.top - rect.height / 2 - y) / scale, -angle.current);
    let nearest: Planet | undefined;
    let best = Infinity;
    for (const planet of view.planets) {
      const distance = Math.hypot(planet.x - point.x, planet.y - point.y);
      if (distance <= Math.max(planet.radius, 9 / scale) && distance < best) {
        best = distance;
        nearest = planet;
      }
    }
    if (nearest) onPick(nearest.coin.id);
  }

  return <canvas ref={canvas} aria-label="Galaxy map. Drag or use arrow keys to pan. Search to select any coin." tabIndex={0}
    onPointerDown={(event) => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      const point = { x: event.clientX, y: event.clientY };
      pointers.current.set(event.pointerId, point);
      origin.current = pointers.current.size === 1 ? point : null;
    }}
    onPointerMove={drag} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
    onKeyDown={(event) => {
      const camera = cameraRef.current;
      switch (event.key) {
        case "+": case "=": zoomAt(1.25); break;
        case "-": zoomAt(.8); break;
        case "0": cameraRef.current = { ...initialCamera }; break;
        case "ArrowLeft": camera.x += 28; break;
        case "ArrowRight": camera.x -= 28; break;
        case "ArrowUp": camera.y += 28; break;
        case "ArrowDown": camera.y -= 28; break;
        default: return;
      }
      event.preventDefault();
      invalidateRef.current();
    }} />;
}
