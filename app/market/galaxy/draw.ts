import { galaxyFit, hash, labelSlot, orbitPoint, type Camera, type LabelBox, type Planet } from "./geometry";
import { formatChange, tileTone } from "../pixel-art";

export type View = {
  planets: Planet[];
  selected: string;
  labels: boolean;
  focusedLabels?: boolean;
  paths: boolean;
  orbits: boolean;
  auto: boolean;
  camera: Camera;
  global: boolean;
  portrait: boolean;
};

export const priceFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumSignificantDigits: 6 });

const colors = {
  up: ["#103326", "#255b43", "#4f9e74", "#bbefcf"],
  down: ["#3f1821", "#753239", "#ba644f", "#fdbba2"],
  flat: ["#293044", "#515b76", "#899db6", "#e3eff6"],
  unknown: ["#211e31", "#443b5a", "#796990", "#cab6dd"],
  sun: ["#743011", "#c45e10", "#f7931a", "#ffe5a1"],
};
const directionInk = { up: "#a5e8b7", down: "#ffac9f", flat: "#d5e2f3", unknown: "#c8b5df" };

export function direction(value: number | null): keyof typeof directionInk {
  return tileTone(value);
}

function bitmap(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function makeSky(width: number, height: number) {
  const sky = bitmap(Math.ceil(width / 3), Math.ceil(height / 3));
  const ctx = sky.getContext("2d")!;
  for (let y = 0; y < sky.height; y++) for (let x = 0; x < sky.width; x++) {
    const u = x / sky.width, v = y / sky.height;
    const grain = ((Math.imul(x + 17, 16807) ^ Math.imul(y + 71, 48271)) & 255) / 255;
    const dust = Math.max(0, .27 - Math.abs(v - .83 + u * .58 + .12 * Math.sin(u * 8))) *
      (.45 + .55 * Math.sin(u * 12 + v * 7) ** 2);
    const red = Math.floor(4 + dust * 46 + grain * 2);
    ctx.fillStyle = `rgb(${red},${Math.floor(4 + dust * 23)},${Math.floor(9 + dust * 65)})`;
    ctx.fillRect(x, y, 1, 1);
  }
  for (const [u, v, tilt] of [[.11, .22, .39], [.84, .73, -.42], [.8, .16, .16]]) {
    const x = u * sky.width, y = v * sky.height;
    for (let i = 0; i < 110; i++) {
      const a = i * 2.39996;
      const distance = 2 + i / 11;
      const dx = Math.cos(a) * distance, dy = Math.sin(a) * distance * .35;
      ctx.fillStyle = i % 7 === 0 ? "#6a5676" : i % 3 === 0 ? "#3f354e" : "#251d39";
      ctx.fillRect(Math.floor(x + dx * Math.cos(tilt) - dy * Math.sin(tilt)),
        Math.floor(y + dx * Math.sin(tilt) + dy * Math.cos(tilt)), 1, 1);
    }
    ctx.fillStyle = "#827294";
    ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
  }
  return sky;
}

function sprite(planet: Planet, sun: boolean) {
  const size = sun ? 64 : 40;
  const image = bitmap(size, size);
  const ctx = image.getContext("2d")!;
  const seed = hash(planet.coin.id);
  const palette = colors[sun ? "sun" : direction(planet.coin.change)];
  const terrainType = seed % 3;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = (x + .5) / (size / 2) - 1, py = (y + .5) / (size / 2) - 1;
    const distance = px * px + py * py;
    if (distance > 1) continue;
    const grain = ((Math.imul(seed ^ (x + y * 71), 1597334677) >>> 21) & 31) / 31;
    const strata = Math.sin(py * (7 + seed % 8) + px * 3 + Math.sin(px * 6) * .8);
    const continents = Math.sin(px * 9 + py * 3) * Math.cos(py * 11 - px * 4) + Math.sin(px * 4 - py * 7) * .4;
    const ground = sun ? strata * .13 + continents * .19 : terrainType === 0 ? strata * .23
      : terrainType === 1 ? continents * .25 : (strata + continents) * .13;
    const light = Math.max(0, -.46 * px - .57 * py + .67 * Math.sqrt(1 - distance));
    const band = Math.max(0, Math.min(3, Math.floor((light + ground + grain * .18) * 4)));
    ctx.fillStyle = distance > .87 && px + py < -.05 ? palette[3] : palette[band];
    ctx.fillRect(x, y, 1, 1);
  }
  return image;
}

function corona(phase: number) {
  const size = 96;
  const image = bitmap(size, size);
  const ctx = image.getContext("2d")!;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x - 47.5, dy = y - 47.5;
    const distance = Math.hypot(dx, dy);
    if (distance < 31 || distance > 47) continue;
    const turn = Math.atan2(dy, dx);
    const pulse = phase * Math.PI / 8;
    const spikes = 34 + 8 * Math.max(0, Math.sin(turn * 9 + pulse) * Math.sin(turn * 15 - pulse));
    const grain = ((Math.imul(x + y * 101, 1597334677) >>> 21) & 31) / 31;
    if (distance < 34 || (distance < spikes && grain > .12)) {
      ctx.fillStyle = distance < 34 ? "#f99a367a" : grain > .78 ? "#f7931a91" : "#dd631947";
    } else {
      const falloff = (47 - distance) / 16;
      ctx.fillStyle = `rgba(247,115,24,${falloff * .12})`;
    }
    ctx.fillRect(x, y, 1, 1);
  }
  return image;
}

function drawCenterBadge(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  screenR: number,
  ratio: number,
  symbol: string,
  tone: keyof typeof directionInk,
  logo: HTMLImageElement | undefined,
  sun: boolean,
) {
  const readyLogo = logo && logo.naturalWidth > 0 && logo.naturalHeight > 0 ? logo : undefined;
  ctx.save();
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  if (readyLogo) {
    ctx.fillStyle = "#0a090dcc";
    ctx.beginPath();
    ctx.arc(sx, sy, screenR + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = sun ? "#f7931aa8" : `${directionInk[tone]}70`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sx, sy, screenR + 1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(sx, sy, screenR, 0, Math.PI * 2);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const fit = Math.min((screenR * 2) / readyLogo.naturalWidth, (screenR * 2) / readyLogo.naturalHeight);
    const drawW = readyLogo.naturalWidth * fit;
    const drawH = readyLogo.naturalHeight * fit;
    ctx.drawImage(readyLogo, sx - drawW / 2, sy - drawH / 2, drawW, drawH);
  } else if (!sun && screenR >= 5) {
    const ticker = (symbol.trim() || "?").slice(0, 4).toUpperCase();
    ctx.fillStyle = "#121118d9";
    ctx.beginPath();
    ctx.arc(sx, sy, screenR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = directionInk[tone];
    ctx.lineWidth = 1;
    ctx.stroke();

    let fontPx = Math.max(6.5, Math.min(16, screenR * 0.82));
    ctx.font = `bold ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const measured = ctx.measureText(ticker).width;
    const maxTextWidth = screenR * 1.6;
    if (measured > maxTextWidth && measured > 0) {
      fontPx = Math.max(6, fontPx * (maxTextWidth / measured));
      ctx.font = `bold ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    }
    ctx.fillStyle = "#fff8e7";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ticker, sx, sy + 0.5);
  }
  ctx.restore();
}

export function drawGalaxy(
  ctx: CanvasRenderingContext2D, width: number, height: number, ratio: number, angle: number, phase: number,
  view: View, sky: HTMLCanvasElement, sprites: Map<string, HTMLCanvasElement>, getLogo: (url: string) => HTMLImageElement | undefined,
) {
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sky, 0, 0, width, height);
  for (let i = 0; i < 122; i++) {
    const seed = Math.imul(i + 1, 2654435761) >>> 0;
    ctx.fillStyle = ["#333446", "#515975", "#746b81", "#b5a488"][i % 4];
    const x = Math.floor((seed & 65535) / 65535 * width);
    const y = Math.floor((seed >>> 16) / 65535 * height);
    if (i % 31 === 0) { ctx.fillRect(x - 2, y, 5, 1); ctx.fillRect(x, y - 2, 1, 5); }
    else ctx.fillRect(x, y, 1, 1);
  }

  const scale = galaxyFit(width, height, view.portrait) * view.camera.zoom;
  const centerX = width / 2 + view.camera.x, centerY = height / 2 + view.camera.y;
  const stretchX = view.portrait ? .88 : 1.62, stretchY = view.portrait ? 1.04 : .82;
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(scale, scale);
  ctx.lineWidth = 1 / scale;
  if (view.orbits) {
    ctx.strokeStyle = "#55463e88";
    for (const ring of [116, 168, 217, 268]) {
      ctx.beginPath();
      ctx.ellipse(0, 0, ring * stretchX, ring * stretchY, angle, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (let i = 0; i < 52; i++) {
    const seed = hash(`asteroid-${i}`);
    const turn = seed / 2 ** 32 * Math.PI * 2;
    const distance = 190 + seed % 30;
    const point = orbitPoint(Math.cos(turn) * distance * stretchX, Math.sin(turn) * distance * stretchY, angle);
    ctx.fillStyle = i % 6 === 0 ? "#8b654c" : "#5e5264";
    ctx.fillRect(point.x, point.y, 1 + seed % 3, 1 + seed % 3);
  }

  const onscreen: {
    coin: Planet["coin"]; sx: number; sy: number; disk: number; selected: boolean; tone: ReturnType<typeof direction>;
  }[] = [];
  for (const planet of view.planets) {
    const { coin, radius } = planet;
    const { x, y } = orbitPoint(planet.x, planet.y, angle);
    const sx = x * scale + centerX, sy = y * scale + centerY, disk = radius * scale;
    if (sx + disk < 0 || sy + disk < 0 || sx - disk > width || sy - disk > height) continue;
    const sun = view.global && coin.id === "bitcoin";
    const selected = coin.id === view.selected;
    const tone = direction(coin.change);
    if (view.paths && (selected || hash(coin.id) % 8 === 0) && (planet.x || planet.y)) {
      const trail = orbitPoint(planet.x, planet.y, angle - .11);
      ctx.strokeStyle = "#7a605b";
      ctx.setLineDash([2 / scale, 5 / scale]);
      ctx.beginPath();
      ctx.moveTo(trail.x, trail.y);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (sun) {
      const key = `corona-${phase}`;
      let halo = sprites.get(key);
      if (!halo) { halo = corona(phase); sprites.set(key, halo); }
      ctx.drawImage(halo, x - radius * 1.5, y - radius * 1.5, radius * 3, radius * 3);
    }
    const ring = !sun && disk >= 13 && hash(coin.id) % 3 === 0;
    if (ring) {
      ctx.strokeStyle = "#9a896f";
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.46, radius * .32, -.33, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    const key = coin.id + (sun ? "sun" : tone);
    let texture = sprites.get(key);
    if (!texture) { texture = sprite(planet, sun); sprites.set(key, texture); }
    ctx.drawImage(texture, x - radius, y - radius, radius * 2, radius * 2);
    if (ring) {
      ctx.strokeStyle = "#c8af83";
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.46, radius * .32, -.33, 0, Math.PI);
      ctx.stroke();
    }
    const logo = coin.logo && disk >= 7 ? getLogo(coin.logo) : undefined;
    if (logo || (!sun && disk >= 10)) {
      const screenR = radius * (sun ? .48 : .49) * scale;
      drawCenterBadge(ctx, sx, sy, screenR, ratio, coin.symbol, tone, logo, sun);
    }
    if (sun && !logo) {
      const mark = ["...#.#...", "...#.#...", ".######..", "..#...##.", "..#...##.", "..#####..",
        "..#...##.", "..#...##.", ".######..", "...#.#...", "...#.#..."];
      const pixel = radius / 12;
      ctx.beginPath();
      ctx.arc(x, y, radius * .55, 0, Math.PI * 2);
      ctx.fillStyle = "#33160dee";
      ctx.fill();
      ctx.strokeStyle = "#f7931a";
      ctx.stroke();
      ctx.fillStyle = "#fff8e7";
      for (const [row, line] of mark.entries()) for (let col = 0; col < line.length; col++) {
        if (line[col] === "#") ctx.fillRect(x + (col - 4.5) * pixel, y + (row - 5.5) * pixel, pixel, pixel);
      }
    }
    if (selected) {
      ctx.strokeStyle = "#f7931a";
      const r = radius + (sun ? 9 : 5) / scale;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, r + 4 / scale, -.26, .26);
      ctx.moveTo(x - (r + 4 / scale) * Math.cos(.26), y + (r + 4 / scale) * Math.sin(.26));
      ctx.arc(x, y, r + 4 / scale, Math.PI - .26, Math.PI + .26);
      ctx.stroke();
    }
    const focus = !view.labels && view.focusedLabels && (selected || coin.id === "bitcoin");
    if ((view.labels && (selected || disk >= 4)) || focus) onscreen.push({ coin, sx, sy, disk, selected, tone });
  }
  ctx.restore();

  const reserved: LabelBox[] = onscreen.map(({ sx, sy, disk }) => ({
    x: sx - disk, y: sy - disk, width: disk * 2, height: disk * 2,
  }));
  onscreen.sort((a, b) => Number(b.selected) - Number(a.selected) || b.disk - a.disk);
  ctx.textBaseline = "middle";
  ctx.font = "bold 11px monospace";
  for (const { coin, sx, sy, disk, selected, tone } of onscreen) {
    const keepFocus = !view.labels && view.focusedLabels && (selected || coin.id === "bitcoin");
    if (!keepFocus && !selected && disk < 8 && view.camera.zoom < 2) continue;
    const symbol = coin.symbol.slice(0, 12);
    const price = coin.price === null ? "Price N/A" : priceFormat.format(coin.price);
    const move = coin.change === null || !Number.isFinite(coin.change) ? "Change N/A" : formatChange(coin.change);
    const rich = selected || disk >= 16 || view.camera.zoom >= 2.5;
    const money = `${price}  ${move}`;
    const richWidth = Math.max(ctx.measureText(symbol).width, ctx.measureText(money).width) + 12;
    const radius = disk + (selected ? 6 : 2);
    const detailed = rich ? labelSlot(sx, sy, radius, richWidth, 34, { width, height }, reserved) : undefined;
    const box = detailed ?? labelSlot(sx, sy, radius, ctx.measureText(symbol).width + 12, 19, { width, height }, reserved);
    if (!box) continue;
    reserved.push(box);
    ctx.fillStyle = "#101018ee";
    ctx.fillRect(box.x, box.y, box.width, box.height);
    ctx.fillStyle = selected ? "#f7931a" : "#66545f";
    ctx.fillRect(box.x, box.y, 2, box.height);
    ctx.fillStyle = "#fff";
    ctx.fillText(symbol, box.x + 6, box.y + 10);
    if (detailed) {
      ctx.fillStyle = directionInk[tone];
      ctx.fillText(money, box.x + 6, box.y + 24);
    }
  }
}
