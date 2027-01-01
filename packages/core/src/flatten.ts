import { dist, type Point } from './geometry';
import type { Pixels } from './trace';

/** Where a flat thing, such as a sticker or a sheet of paper, lies in a photo. In pixels of the photo. */
export interface PhotoFrame {
  /** Left top, right top, right bottom, left bottom. */
  corners: [Point, Point, Point, Point];
  /** How far the middle of each side lies outside the straight line between its corners: top, right, bottom, left. */
  bends: [number, number, number, number];
}

/** The map from the unit square to the four corners, as a photo sees it (Heckbert). */
function perspective([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]: PhotoFrame['corners']) {
  const [dx1, dx2, dx3] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
  const [dy1, dy2, dy3] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
  const all = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / all;
  const h = (dx1 * dy3 - dx3 * dy1) / all;
  const [a, b] = [x1 - x0 + g * x1, x3 - x0 + h * x3];
  const [d, e] = [y1 - y0 + g * y1, y3 - y0 + h * y3];
  return (u: number, v: number): Point => {
    const w = g * u + h * v + 1;
    return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w];
  };
}

/** From a place on the flat thing, 0 to 1 both ways, to the photo. */
function mapOf({ corners, bends }: PhotoFrame) {
  const flat = perspective(corners);
  // At a right angle to each side, away from the middle of the frame.
  const out = corners.map((from, i): Point => {
    const to = corners[(i + 1) % 4]!;
    const length = dist(from, to) || 1;
    return [((to[1] - from[1]) / length) * bends[i]!, (-(to[0] - from[0]) / length) * bends[i]!];
  });
  const [top, right, bottom, left] = out as [Point, Point, Point, Point];
  return (u: number, v: number): Point => {
    const [x, y] = flat(u, v);
    const [across, down] = [4 * u * (1 - u), 4 * v * (1 - v)];
    const at = (i: 0 | 1) =>
      across * ((1 - v) * top[i] + v * bottom[i]) + down * (u * right[i] + (1 - u) * left[i]);
    return [x + at(0), y + at(1)];
  };
}
export const pointIn = (frame: PhotoFrame, [u, v]: Point): Point => mapOf(frame)(u, v);

/** Whether the corners go around clockwise without a dent, so the photo shows the thing from the front. */
export const isUsable = ({ corners }: PhotoFrame): boolean =>
  corners.every(([x, y], i) => {
    const [[ax, ay], [bx, by]] = [corners[(i + 1) % 4]!, corners[(i + 2) % 4]!];
    return (ax - x) * (by - ay) - (ay - y) * (bx - ax) > 1;
  });

/**
 * How wide and high it looks, in pixels.
 * ponytail: the mean of opposite sides. Something seen from far aside is wider than that, so the user can change it.
 */
export function frameSize({ corners: [a, b, c, d] }: PhotoFrame): [width: number, height: number] {
  return [(dist(a, b) + dist(d, c)) / 2, (dist(a, d) + dist(b, c)) / 2];
}

/** What is inside the frame, seen from the front, with as many pixels as asked for. Outside the photo it is white. */
export function flatten({ data, width, height }: Pixels, frame: PhotoFrame, w: number, h: number): Pixels {
  const to = mapOf(frame);
  const out = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let row = 0; row < h; row++)
    for (let column = 0; column < w; column++) {
      const [x, y] = to((column + 0.5) / w, (row + 0.5) / h);
      if (!(x >= 0 && y >= 0 && x < width && y < height)) continue;
      // Between the middles of four pixels.
      const [px, py] = [Math.max(0, x - 0.5), Math.max(0, y - 0.5)];
      const [x0, y0] = [Math.floor(px), Math.floor(py)];
      const [x1, y1] = [Math.min(width - 1, x0 + 1), Math.min(height - 1, y0 + 1)];
      const [fx, fy] = [px - x0, py - y0];
      const at = (row * w + column) * 4;
      for (let i = 0; i < 4; i++) {
        const value = (xx: number, yy: number) => data[(yy * width + xx) * 4 + i]!;
        out[at + i] =
          (value(x0, y0) * (1 - fx) + value(x1, y0) * fx) * (1 - fy) +
          (value(x0, y1) * (1 - fx) + value(x1, y1) * fx) * fy;
      }
    }
  return { data: out, width: w, height: h };
}

/** The light is measured in this many places along the longest side... */
const PLACES = 100;
/** ...and is that of the lightest place within so many of them. So thin lines are no shadow, whatever their color. */
const REACH = 4;
/** The lightest part of a place, because there may be ink in the rest. */
const LIGHTEST = 0.25;
/**
 * A shadow leaves at least this share of the light, and takes about as much of every color. All else is ink.
 * ponytail: so a wide area of gray ink counts as shadow and gets hollow. Then the user can turn this off.
 */
const SHADOW = { light: 0.35, tint: 0.2 };
/** This share of the places is lighter than what paper is compared with. */
const BEST = 0.1;

/** Takes the shadows off light paper, and its tint. Gray areas become light too, so this is only for paper. */
export function evenLight({ data, width, height }: Pixels): Pixels {
  const size = Math.max(2, Math.ceil(Math.max(width, height) / PLACES));
  const [w, h] = [Math.ceil(width / size), Math.ceil(height / size)];
  const lightest = [0, 1, 2].map((channel) => {
    const places: Float32Array = new Float32Array(w * h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const values: number[] = [];
        for (let y = j * size; y < Math.min(height, (j + 1) * size); y++)
          for (let x = i * size; x < Math.min(width, (i + 1) * size); x++)
            values.push(data[(y * width + x) * 4 + channel]!);
        values.sort((a, b) => b - a);
        places[j * w + i] = mean(...values.slice(0, Math.ceil(values.length * LIGHTEST)));
      }
    return places;
  });
  const isInk = inkOf(lightest, w, h);
  const light = lightest.map((found) => {
    let places = filledIn(found, isInk, w, h);
    for (const [reach, join] of [
      [REACH, Math.max],
      [REACH, Math.min],
      [1, mean],
      [1, mean],
    ] as const)
      places = around(places, w, h, reach, join);
    return places;
  });
  const out = new Uint8ClampedArray(data);
  for (let y = 0; y < height; y++) {
    const py = Math.min(h - 1, Math.max(0, (y + 0.5) / size - 0.5));
    const [y0, fy] = [Math.floor(py), py % 1];
    const y1 = Math.min(h - 1, y0 + 1);
    for (let x = 0; x < width; x++) {
      const px = Math.min(w - 1, Math.max(0, (x + 0.5) / size - 0.5));
      const [x0, fx] = [Math.floor(px), px % 1];
      const x1 = Math.min(w - 1, x0 + 1);
      light.forEach((places, channel) => {
        const paper =
          (places[y0 * w + x0]! * (1 - fx) + places[y0 * w + x1]! * fx) * (1 - fy) +
          (places[y1 * w + x0]! * (1 - fx) + places[y1 * w + x1]! * fx) * fy;
        const at = (y * width + x) * 4 + channel;
        out[at] = (data[at]! * 255) / Math.max(1, paper);
      });
    }
  }
  return { data: out, width, height };
}
const mean = (...values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** 1 for every place where ink covers the paper, or comes so near that it makes it darker. */
function inkOf(channels: Float32Array[], w: number, h: number): Float32Array {
  const paper = channels.map((places) => places.toSorted()[Math.floor(places.length * (1 - BEST))] || 1);
  const isInk = channels[0]!.map((_, i) => {
    const shares = channels.map((places, channel) => places[i]! / paper[channel]!);
    const least = Math.min(...shares);
    return Number(least < SHADOW.light || Math.max(...shares) - least > SHADOW.tint);
  });
  const wider = around(isInk, w, h, 1, Math.max);
  return wider.includes(0) ? wider : isInk;
}

/** Under ink the light is like that around it. */
function filledIn(places: Float32Array, isInk: Float32Array, w: number, h: number): Float32Array {
  let known = isInk.map((ink) => 1 - ink);
  let sums = places.map((value, i) => value * known[i]!);
  while (known.includes(0)) {
    const [total, count] = [sums, known].map((of) => around(of, w, h, 1, mean)) as [
      Float32Array,
      Float32Array,
    ];
    if (!count.some(Boolean)) return places;
    sums = sums.map((value, i) => (known[i] ? value : count[i] ? total[i]! / count[i]! : 0));
    known = known.map((is, i) => is || Number(count[i]! > 0));
  }
  return sums;
}

/** Every value joined with those around it, first along the rows and then along the columns. */
function around(
  places: Float32Array,
  w: number,
  h: number,
  reach: number,
  join: (...values: number[]) => number,
): Float32Array {
  const line = (from: Float32Array, count: number, step: number, at: number, length: number) => {
    const near: number[] = [];
    for (let k = Math.max(0, count - reach); k <= Math.min(length - 1, count + reach); k++)
      near.push(from[at + (k - count) * step]!);
    return join(...near);
  };
  const across = places.map((_, i) => line(places, i % w, 1, i, w));
  return across.map((_, i) => line(across, Math.floor(i / w), w, i, h));
}

/** Gray or nearly so, and not dark: the least for paper in bad light. */
const PAPER = { light: 70, tint: 0.3 };
/** Whether the edge of a picture looks like paper, as far as that can be known. */
export function isOnPaper({ data, width, height }: Pixels): boolean {
  let [paper, all] = [0, 0];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x += y === 0 || y === height - 1 ? 1 : Math.max(1, width - 1)) {
      const at = (y * width + x) * 4;
      const [r, g, b] = [data[at]!, data[at + 1]!, data[at + 2]!];
      const most = Math.max(r, g, b);
      all++;
      if (most > PAPER.light && (most - Math.min(r, g, b)) / most < PAPER.tint) paper++;
    }
  return paper > 0.8 * all;
}
