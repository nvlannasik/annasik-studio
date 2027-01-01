import { type Box, bounds, type Path, type Point } from './geometry';

/** What is seen as one letter, or a glyph of a font. Lines inside each other are holes. */
export interface Letter {
  paths: Path[];
  box: Box;
}
/** A font, tried on a line of letters. */
export interface FontFit {
  /** 1 is the same, below about 0.6 it is another font or another text. */
  score: number;
  /** From the units of the glyphs to those of the letters. */
  scale: number;
  /** How wide the letters are for their height, compared with the font. */
  stretch: number;
  /** More room between the letters than in the font, in the units of the glyphs and before they are stretched. */
  spacing: number;
  /** The left edge of the first letter, and the line that they stand on. */
  x: number;
  y: number;
}

/** Parts that are above each other for this share of the narrower one are one letter, such as the dot of an i. */
const ABOVE = 0.6;
/** Letters are compared at so many places across and along. */
const GRID = 40;
/** All letters of a text are stretched alike, so a font that needs another stretch for each is another font. */
const UNEVEN = 0.5;
/** So many glyphs can have grown together, and so many parts can be one letter that fell apart. */
const MOST = { glyphs: 30, parts: 3 };
/** What it takes to say that letters grew together, instead of being a bit wider. */
const JOINED = 0.05;

const around = (letters: Letter[]): Letter => {
  const paths = letters.flatMap((letter) => letter.paths);
  return letters.length === 1 ? letters[0]! : { paths, box: bounds(paths) };
};
export const letterOf = (paths: Path[]): Letter => ({ paths, box: bounds(paths) });

/** Shapes of one line of text as letters, from left to right. Each part has its holes with it. */
export function lettersIn(parts: Path[][]): Letter[] {
  const out: Letter[] = [];
  for (const part of parts.map(letterOf).sort((a, b) => a.box.x - b.box.x)) {
    const last = out.at(-1);
    const common = last && Math.min(last.box.x + last.box.w, part.box.x + part.box.w) - part.box.x;
    if (last && common! > ABOVE * Math.min(last.box.w, part.box.w))
      out[out.length - 1] = around([last, part]);
    else out.push(part);
  }
  return out;
}

/** Whether it is filled, at every place of a grid over its box. So its size and its stretch do not count. */
function gridOf({ paths, box }: Letter): Uint8Array {
  const grid = new Uint8Array(GRID * GRID);
  for (let row = 0; row < GRID; row++) {
    const y = box.y + ((row + 0.5) / GRID) * box.h;
    const crossed: number[] = [];
    for (const { pts } of paths)
      pts.forEach(([bx, by], i) => {
        const [ax, ay] = pts.at(i - 1)!;
        if (ay > y !== by > y) crossed.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      });
    crossed.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossed.length; i += 2) {
      const [from, to] = [crossed[i]!, crossed[i + 1]!].map((x) =>
        Math.max(0, Math.min(GRID, Math.round(((x - box.x) / (box.w || 1)) * GRID))),
      ) as [number, number];
      grid.fill(1, row * GRID + from, row * GRID + to);
    }
  }
  return grid;
}
function likeness(a: Uint8Array, b: Uint8Array): number {
  let [both, any] = [0, 0];
  a.forEach((is, i) => {
    both += is & b[i]!;
    any += is | b[i]!;
  });
  return any ? both / any : 0;
}

type Pair = readonly [letters: number[], glyphs: number[]];
const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);

/** Which glyphs each letter is. `words` tells the word of each glyph: letters only grow together within one. */
function pairUp(letters: Letter[], glyphs: Letter[], words: number[]): Pair[] | null {
  const [n, m] = [letters.length, glyphs.length];
  if (n === m) return letters.map((_, i) => [[i], [i]]);
  const total = (all: Letter[]) => all.reduce((sum, { box }) => sum + box.w, 0);
  const k = total(glyphs) / total(letters);
  const width = (all: Letter[], from: number, to: number) => {
    const [a, b] = [all[from]!.box, all[to - 1]!.box];
    return Math.max(b.x + b.w - a.x, 1e-9);
  };
  // The cheapest way to have used the first i letters and the first j glyphs.
  const cost = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Number.POSITIVE_INFINITY));
  const from = Array.from({ length: n + 1 }, () => new Array<Point | null>(m + 1).fill(null));
  cost[0]![0] = 0;
  const go = (i: number, j: number, di: number, dj: number) => {
    const off = Math.abs(Math.log((width(letters, i, i + di) * k) / width(glyphs, j, j + dj)));
    const sum = cost[i]![j]! + off + JOINED * (di + dj - 2);
    if (sum >= cost[i + di]![j + dj]!) return;
    cost[i + di]![j + dj] = sum;
    from[i + di]![j + dj] = [i, j];
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      if (!Number.isFinite(cost[i]![j]!)) continue;
      for (let dj = 1; dj <= MOST.glyphs && j + dj <= m && words[j + dj - 1] === words[j]; dj++)
        go(i, j, 1, dj);
      for (let di = 2; di <= MOST.parts && i + di <= n; di++) go(i, j, di, 1);
    }
  const pairs: Pair[] = [];
  for (let at: Point = [n, m]; at[0] > 0; ) {
    const before = from[at[0]]![at[1]];
    if (!before) return null;
    pairs.unshift([range(before[0], at[0]), range(before[1], at[1])]);
    at = before;
  }
  return pairs;
}

/** The line y = a + b * x nearest to all points, as [a, b]. */
function fitLine(pts: Point[]): Point {
  const mean = (i: 0 | 1) => pts.reduce((sum, p) => sum + p[i], 0) / pts.length;
  const [mx, my] = [mean(0), mean(1)];
  const over = pts.reduce((sum, [x, y]) => sum + (x - mx) * (y - my), 0);
  const b = over / pts.reduce((sum, [x]) => sum + (x - mx) ** 2, 0);
  return [my - b * mx, b];
}
const median = (values: number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]!;

/**
 * How well glyphs of a font, laid out as one line with y = 0 as its base, look like letters in a photo. `columns` is
 * the place of each glyph in the text, spaces included.
 */
export function fitFont(letters: Letter[], glyphs: Letter[], columns: number[]): FontFit | null {
  const words: number[] = [];
  columns.forEach((column, i) => {
    words.push(i ? words[i - 1]! + Number(column > columns[i - 1]! + 1) : 0);
  });
  const pairs = letters.length && glyphs.length ? pairUp(letters, glyphs, words) : null;
  if (!pairs) return null;
  const both = pairs.map(([a, b]) => ({
    seen: around(a.map((i) => letters[i]!)),
    made: around(b.map((i) => glyphs[i]!)),
    first: columns[b[0]!]!,
    last: columns[b.at(-1)!]!,
  }));
  // A dot or a dash tells little.
  const weights = both.map(({ seen: { box } }) => Math.sqrt(box.w * box.h));
  const all = weights.reduce((a, b) => a + b, 0) || 1;
  const mean = (values: number[]) => values.reduce((sum, value, i) => sum + value * weights[i]!, 0) / all;
  const shapes = both.map(({ seen: { box: a }, made: { box: b } }) => Math.log((a.w * b.h) / (a.h * b.w)));
  const even = mean(shapes);
  const uneven = Math.sqrt(mean(shapes.map((shape) => (shape - even) ** 2)));
  const like = mean(both.map(({ seen, made }) => likeness(gridOf(seen), gridOf(made))));

  const [y, scale] = fitLine(
    both.flatMap(({ seen: { box: a }, made: { box: b } }): Point[] => [
      [b.y, a.y],
      [b.y + b.h, a.y + a.h],
    ]),
  );
  const across = median(both.map(({ seen, made }) => seen.box.w / made.box.w));
  // Both ends of the line are where they were. What is left goes between the letters.
  const [start, end] = [both[0]!, both.at(-1)!];
  const ends = (at: 'seen' | 'made') => end[at].box.x + end[at].box.w - start[at].box.x;
  const gaps = end.last - start.first;
  return {
    score: like - UNEVEN * uneven,
    scale,
    stretch: across / scale,
    spacing: gaps ? (ends('seen') / across - ends('made')) / gaps : 0,
    x: start.seen.box.x,
    y,
  };
}
