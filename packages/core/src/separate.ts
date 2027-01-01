import { type Path, simplifyLoop } from './geometry';
import { difference, finishTrace, type Pixels, smoothField, traceField } from './trace';

const FAR = Number.POSITIVE_INFINITY;

/** A picture in flat colors. */
export interface Separation {
  /** As #rrggbb, light ones first. */
  palette: string[];
  /** For every pixel the number of its color, counted from 1. 0 is where nothing is. */
  labels: Uint8Array;
  width: number;
  height: number;
}

export const MAX_LAYERS = 8;
/** Areas smaller than a square of this size, in mm, join what is around them. Nobody can weed them. */
const SPECK_MM = 1;
/** An opening narrower than twice this is closed, where the overlaps from both sides almost meet. */
const SLIVER_MM = 0.25;
/** Colors closer to each other than this are one. 1 is black against white. */
const SAME_COLOR = 0.1;
/** Compressing an image leaves traces of similar shades. They are at most this far from the real color... */
const DIRT_COLOR = 0.2;
/** ...and cover at most this much of what it covers. */
const DIRT_SHARE = 0.05;
/** The steps that pixels make in a slanted edge, after smoothing. */
const STEPS_PIXELS = 0.3;
/** The share of an area that has to lie along the edge of the picture to be no part of it. */
const MOSTLY = 0.8;
/** Between neighbors, in steps of 255. More is an edge, whose blends are no colors of the design. */
const FLAT = 13;

interface Color {
  rgb: number[];
  count: number;
}

/**
 * Splits a picture into the colors it is made of. Without `count` it finds out how many there are. Blends at soft
 * edges belong to the most similar color beside them. `scale` is the size of a pixel in mm. Areas smaller than a square
 * of `speck` mm join what is around them, and so do strips along the edge of the picture that are less than about `edge` mm wide.
 */
export function separate(
  pixels: Pixels,
  {
    count,
    scale,
    speck = SPECK_MM,
    edge = 0,
  }: { count?: number; scale: number; speck?: number; edge?: number },
): Separation {
  const { data, width, height } = pixels;
  const labels = new Uint8Array(width * height);
  const flat = flatPixels(pixels);
  const colors = colorsOf(data, flat, (speck / scale) ** 2 / 4, count);
  if (!colors.length) return { palette: [], labels, width, height };

  const rgbAt = (i: number) => [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!];
  const nearest = (rgb: number[], among: number[]) => {
    let [best, least] = [among[0]!, FAR];
    for (const label of among) {
      const away = difference(rgb, colors[label - 1]!.rgb);
      if (away < least) [best, least] = [label, away];
    }
    return best;
  };
  const all = colors.map((_, i) => i + 1);
  const known = new Map<number, number>();
  const ownLabel = (i: number) => {
    const key = (data[i * 4]! << 16) | (data[i * 4 + 1]! << 8) | data[i * 4 + 2]!;
    const label = known.get(key) ?? nearest(rgbAt(i), all);
    known.set(key, label);
    return label;
  };
  for (let i = 0; i < labels.length; i++) if (flat[i]) labels[i] = ownLabel(i);

  // From the flat areas inwards into the edges, until they meet.
  const isShape = (i: number) => data[i * 4 + 3]! >= 128;
  const around = neighbors(width, height);
  let ring: number[] = [];
  const isWaiting = new Uint8Array(labels.length);
  const wait = (i: number, to: number[]) => {
    if (labels[i] || isWaiting[i] || !isShape(i)) return;
    isWaiting[i] = 1;
    to.push(i);
  };
  for (let i = 0; i < labels.length; i++) if (labels[i]) for (const j of around(i)) wait(j, ring);
  while (ring.length) {
    const found = ring.map((i) => {
      const beside = around(i).flatMap((j) => labels[j] || []);
      return beside.every((label) => label === beside[0]) ? beside[0]! : nearest(rgbAt(i), beside);
    });
    ring.forEach((i, k) => {
      labels[i] = found[k]!;
    });
    const next: number[] = [];
    for (const i of ring) for (const j of around(i)) wait(j, next);
    ring = next;
  }
  // Lines too thin to have a flat part.
  for (let i = 0; i < labels.length; i++) if (!labels[i] && isShape(i)) labels[i] = ownLabel(i);

  joinSpecks(labels, width, height, (speck / scale) ** 2, edge / scale);
  return sorted(colors, { labels, width, height });
}

/** The pixels above, below and on both sides. */
const neighbors = (width: number, height: number) => (i: number) => {
  const x = i % width;
  const beside: number[] = [];
  if (x > 0) beside.push(i - 1);
  if (x < width - 1) beside.push(i + 1);
  if (i >= width) beside.push(i - width);
  if (i < width * (height - 1)) beside.push(i + width);
  return beside;
};

/** 1 for pixels that look like their neighbors, so not on an edge. */
export function flatPixels({ data, width, height }: Pixels): Uint8Array {
  const flat = new Uint8Array(width * height);
  const isLike = (a: number, b: number) =>
    data[b + 3]! >= 250 &&
    Math.abs(data[a]! - data[b]!) <= FLAT &&
    Math.abs(data[a + 1]! - data[b + 1]!) <= FLAT &&
    Math.abs(data[a + 2]! - data[b + 2]!) <= FLAT;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const at = i * 4;
      flat[i] = Number(
        data[at + 3]! >= 250 &&
          (x === 0 || isLike(at, at - 4)) &&
          (x === width - 1 || isLike(at, at + 4)) &&
          (y === 0 || isLike(at, at - 4 * width)) &&
          (y === height - 1 || isLike(at, at + 4 * width)),
      );
    }
  return flat;
}

/** The colors that cover most, each with everything similar to it. Joins the least important ones down to `count`. */
export function colorsOf(data: Uint8ClampedArray, flat: Uint8Array, least: number, count?: number): Color[] {
  /** Per 8 steps of every channel: the sums, and how many. */
  const bins = new Map<number, [number, number, number, number]>();
  for (let i = 0; i < flat.length; i++) {
    if (!flat[i]) continue;
    const [r, g, b] = [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const bin = bins.get(key);
    if (bin) {
      bin[0] += r;
      bin[1] += g;
      bin[2] += b;
      bin[3]++;
    } else bins.set(key, [r, g, b, 1]);
  }
  const common = [...bins.values()]
    .map(([r, g, b, n]): Color => ({ rgb: [r / n, g / n, b / n], count: n }))
    .sort((a, b) => b.count - a.count);
  let colors: Color[] = [];
  for (const { rgb, count } of common) {
    const similar = colors.find((color) => difference(color.rgb, rgb) < SAME_COLOR);
    if (similar) similar.count += count;
    else colors.push({ rgb, count });
  }
  colors = colors.filter((color) => color.count >= least);
  // Who asks for more colors can have the smallest shades too.
  if (count === undefined)
    colors = colors.filter(
      (color) =>
        !colors.some(
          (other) => color.count < DIRT_SHARE * other.count && difference(color.rgb, other.rgb) < DIRT_COLOR,
        ),
    );
  while (colors.length > Math.min(MAX_LAYERS, Math.max(1, count ?? MAX_LAYERS))) {
    // What is lost by joining two: more for large areas and for colors that differ much.
    let [cheapest, from, to] = [FAR, 0, 0];
    colors.forEach((a, i) => {
      colors.forEach((b, j) => {
        if (a.count < b.count || i === j) return;
        const loss = ((a.count * b.count) / (a.count + b.count)) * difference(a.rgb, b.rgb) ** 2;
        if (loss < cheapest) [cheapest, from, to] = [loss, j, i];
      });
    });
    colors[to]!.count += colors[from]!.count;
    colors.splice(from, 1);
  }
  return colors;
}

/** Gives every small area, also a small hole, the color that it touches most. */
function joinSpecks(labels: Uint8Array, width: number, height: number, least: number, edge: number) {
  const around = neighbors(width, height);
  const isNearEdge = (i: number) => {
    const x = i % width;
    const y = (i - x) / width;
    return Math.min(x, y, width - 1 - x, height - 1 - y) < edge;
  };
  const isSeen = new Uint8Array(labels.length);
  for (let start = 0; start < labels.length; start++) {
    if (isSeen[start]) continue;
    const label = labels[start]!;
    const area = [start];
    const touching = new Map<number, number>();
    isSeen[start] = 1;
    for (let k = 0; k < area.length; k++)
      for (const j of around(area[k]!)) {
        if (labels[j] !== label) touching.set(labels[j]!, (touching.get(labels[j]!) ?? 0) + 1);
        else if (!isSeen[j]) {
          isSeen[j] = 1;
          area.push(j);
        }
      }
    const isStrip = () => edge > 0 && area.filter(isNearEdge).length > MOSTLY * area.length;
    if ((area.length >= least && !isStrip()) || !touching.size) continue;
    const [to] = [...touching].reduce((a, b) => (b[1] > a[1] ? b : a));
    for (const i of area) labels[i] = to;
  }
}

export const lightOf = ({ rgb: [r, g, b] }: Color) => 0.3 * r! + 0.59 * g! + 0.11 * b!;
export const hexOf = (rgb: number[]) =>
  `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;

/** Without the colors that are no longer anywhere, and light before dark. */
function sorted(colors: Color[], { labels, width, height }: Omit<Separation, 'palette'>): Separation {
  const isUsed = new Set(labels);
  const kept = colors
    .map((color, i) => ({ color, label: i + 1 }))
    .filter(({ label }) => isUsed.has(label))
    .sort((a, b) => lightOf(b.color) - lightOf(a.color));
  const renamed = new Uint8Array(colors.length + 1);
  kept.forEach(({ label }, i) => {
    renamed[label] = i + 1;
  });
  return {
    palette: kept.map(({ color }) => hexOf(color.rgb)),
    labels: labels.map((label) => renamed[label]!),
    width,
    height,
  };
}

/** One color that is cut as if it were another. Both as #rrggbb. */
export interface JoinedColor {
  color: string;
  into: string;
}

/** The same picture with some colors changed into others. Pairs with a color that is not in it are left out. */
export function joinColors<T extends Separation>(picture: T, joined: JoinedColor[]): T {
  const { palette, labels } = picture;
  const known = joined.filter(({ color, into }) => palette.includes(color) && palette.includes(into));
  if (!known.length) return picture;
  const target = palette.map((color) =>
    palette.indexOf(known.find((pair) => pair.color === color)?.into ?? color),
  );
  const kept = palette.filter((_, i) => target.includes(i));
  const renamed = [0, ...target.map((i) => kept.indexOf(palette[i]!) + 1)];
  return { ...picture, palette: kept, labels: labels.map((label) => renamed[label]!) };
}

/**
 * The lines to cut for every color, in mm, in the order given: numbers of colors, from the lowest to the uppermost.
 * Each goes on for `overlap` mm below the ones above it, so that no gap shows when they are pressed a little off. The
 * outer edge stays where it is, also beside colors that are not in the order.
 */
export function layerPaths(
  { labels, width, height }: Separation,
  order: number[],
  { scale, overlap }: { scale: number; overlap: number },
): Path[][] {
  return order.map((label, rank) => {
    const isAbove = new Uint8Array(256);
    for (const other of order.slice(rank + 1)) isAbove[other] = 1;
    const size = labels.length;
    const own = new Float32Array(size);
    for (let i = 0; i < size; i++) if (labels[i] === label) own[i] = 1;
    if (overlap > 0 && rank < order.length - 1) {
      const above = new Uint8Array(size);
      for (let i = 0; i < size; i++) above[i] = isAbove[labels[i]!]!;
      const [reach, close] = [overlap / scale, SLIVER_MM / scale];
      const { away, reached } = grow(own, above, width, reach + close);
      const isOpen = new Uint8Array(size);
      for (let i = 0; i < size; i++) if (above[i] && away[i] === FAR) isOpen[i] = 1;
      const beyond = new Uint8Array(size);
      for (const i of reached) if (away[i]! > reach) beyond[i] = 1;
      const reopened = grow(isOpen, beyond, width, close).away;
      for (const i of reached) if (!beyond[i] || reopened[i] === FAR) own[i] = 1;
    }
    const field = smoothField({ values: own, width, height });
    const lines = traceField(field, 0.5)
      .map(({ pts }) => ({ closed: true, pts: simplifyLoop(pts, STEPS_PIXELS) }))
      .filter(({ pts }) => pts.length > 2);
    // Loses a little in the smoothing, so what was just large enough must not vanish here.
    return finishTrace(lines, {
      scale,
      distance: 0,
      speck: 0.8 * SPECK_MM,
      fillHoles: false,
    });
  });
}

/**
 * How far every pixel of `into` is from `from`, only passing through `into`, and which ones were reached. `FAR` beyond
 * `limit`.
 */
function grow(from: ArrayLike<number>, into: Uint8Array, width: number, limit: number) {
  const size = into.length;
  const away = new Float32Array(size).fill(FAR);
  const nearest = new Int32Array(size);
  const reached: number[] = [];
  const spread = (i: number, source: number) => {
    const x = i % width;
    const sx = source % width;
    const sy = (source - sx) / width;
    const y = (i - x) / width;
    for (let ny = y - 1; ny <= y + 1; ny++)
      for (let nx = Math.max(0, x - 1); nx <= x + 1 && nx < width; nx++) {
        const j = ny * width + nx;
        if (!into[j]) continue;
        const d = Math.sqrt((nx - sx) ** 2 + (ny - sy) ** 2);
        if (d > limit || d >= away[j]! - 1e-3) continue;
        away[j] = d;
        nearest[j] = source;
        reached.push(j);
      }
  };
  for (let i = 0; i < size; i++)
    if (from[i] && (into[i - 1] || into[i + 1] || into[i - width] || into[i + width])) spread(i, i);
  for (let k = 0; k < reached.length; k++) spread(reached[k]!, nearest[reached[k]!]!);
  return { away, reached };
}
