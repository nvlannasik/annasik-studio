import {
  type ColorShape,
  frameSize,
  hexOf,
  type JoinedColor,
  linesAround,
  type Path,
  type PhotoFrame,
  type Pixels,
  type Point,
  shapesToSvg,
  visibleLines,
} from '@jinka/core';
import type { FontMatch } from './matching';
import { type Art, loadArt, readArt } from './svgPicture';
import { NEW_TEXT } from './textLines';
import type { TextSpec } from './useDesign';

/** What was traced from a photo. All in mm, at the size that it was traced at. */
export interface Drawing {
  /** From the lowest to the uppermost. */
  shapes: ColorShape[];
  width: number;
  height: number;
  /** The photo, made flat, to compare with. As WebP, which can be transparent too. */
  photo: Uint8Array;
}

/** A line of text in place of letters that were traced. */
export interface TracedText {
  words: string;
  color: string;
  /** The fonts that look most like the letters, the best first. */
  matches: FontMatch[];
  /** Which of them it has. */
  chosen: number;
  /** How far it was moved from where the letters were. */
  moved: Point;
}
/** What is changed by hand. The texts lie on the shapes. */
export interface Edited {
  shapes: ColorShape[];
  texts: TracedText[];
}

export const NO_TEXTS: TracedText[] = [];
/** A text without words is none. */
export const worded = (texts: TracedText[]) => texts.filter(({ words }) => words.trim());

export const specOf = (words: string, { fontId, stretch, letterSpacing }: FontMatch): TextSpec => ({
  ...NEW_TEXT,
  text: words,
  align: 'left',
  fontId,
  stretch,
  letterSpacing,
});
/** Where its left edge and its line are on the drawing, and how much larger it is there than it is made. */
export const placeOf = ({ scale, x, y }: FontMatch, moved: Point): { scale: number; at: Point } => ({
  scale,
  at: [x + moved[0], y + moved[1]],
});

/** Everything that can be chosen while tracing. */
export interface TraceSpec {
  frame: PhotoFrame;
  /** In mm. */
  width: number;
  /** Height for a width of 1. null follows the frame. */
  ratio: number | null;
  /** Takes shadows off paper. null when it looks like paper. */
  isEven: boolean | null;
  count: number;
  /** In mm. null follows the size. */
  speck: number | null;
  /** How far a curve may be from the photo, in pixels. */
  smoothness: number;
  /** Other colors for those that were found. */
  colors: Record<string, string>;
  /** Colors that were found but are left out. null leaves out the paper. */
  skipped: string[] | null;
  /** The shapes as they were edited by hand. null are those that were found. Any other choice finds them again. */
  edited: Edited | null;
}

export const SMOOTHNESS = { min: 0.5, max: 5 };
const START_MM = 100;
/** Longest side of the flat photo. Small photos are enlarged, because their edges are between the pixels. */
const MAX_PIXELS = 2000;
const ENLARGE = 3;
/** As a share of the longest side. */
const SPECK = 1 / 200;
/** The corners are never put down quite right, so along the edge there is some of what is beside the sign. */
const EDGE = 1 / 250;

/** The whole picture. */
export const wholeFrame = (w: number, h: number): PhotoFrame => ({
  corners: [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ],
  bends: [0, 0, 0, 0],
});
export const firstSpec = (w: number, h: number): TraceSpec => ({
  frame: wholeFrame(w, h),
  width: START_MM,
  ratio: null,
  isEven: null,
  count: 2,
  speck: null,
  smoothness: 2,
  colors: {},
  skipped: null,
  edited: null,
});

const round = (n: number, step: number) => Math.round(n / step) * step;
export function ratioOf({ frame, ratio }: TraceSpec): number {
  const [w, h] = frameSize(frame);
  return ratio ?? h / w;
}
export const heightOf = (spec: TraceSpec) => Math.max(1, round(spec.width * ratioOf(spec), 0.1));
export const speckOf = (spec: TraceSpec) =>
  spec.speck ?? Math.max(0.1, round(Math.max(spec.width, heightOf(spec)) * SPECK, 0.1));
export const edgeOf = (spec: TraceSpec) => Math.max(spec.width, heightOf(spec)) * EDGE;
/** How many pixels the flat photo gets. */
export function pixelsOf(spec: TraceSpec): Point {
  const ratio = heightOf(spec) / spec.width;
  const longest = Math.min(MAX_PIXELS, Math.round(ENLARGE * Math.max(...frameSize(spec.frame))));
  const k = longest / Math.max(1, ratio);
  return [Math.max(1, Math.round(k)), Math.max(1, Math.round(k * ratio))];
}

/** Below this difference between the strongest and the weakest channel it is a gray. */
const GRAY = 26;
/** From here a gray can be white that was in the shade, and up to here it can be black in the light. */
const [WHITE, BLACK] = [110, 75];
/**
 * White in a photo is never quite white, and black never quite black. Printing that would waste ink. The other colors
 * get as much light as it takes to make the lightest one white. That one comes first.
 */
export function cleanColors(palette: string[]): string[] {
  const all = palette.map((hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)));
  const isGray = (c: number[]) => Math.max(...c) - Math.min(...c) <= GRAY;
  const lightest = all[0];
  const white = lightest && isGray(lightest) && Math.min(...lightest) > WHITE ? lightest : [255, 255, 255];
  return all.map((color) => {
    if (isGray(color) && Math.max(...color) < BLACK) return '#000000';
    return hexOf(color.map((n, i) => Math.min(255, (n * 255) / white[i]!)));
  });
}

/** What becomes of every color that was found, the light ones first. */
export function choose(palette: string[], { colors, skipped }: TraceSpec, isPaper: boolean) {
  const leftOut = skipped ?? (isPaper ? palette.slice(0, 1) : []);
  const clean = cleanColors(palette);
  const found = palette.map((from, i) => ({
    from,
    color: colors[from] ?? clean[i]!,
    isIn: !leftOut.includes(from),
  }));
  /** The same color twice is one shape, so there is no line between them. */
  const joined = found.flatMap(({ from, color, isIn }, i): JoinedColor[] => {
    const first = found.slice(0, i).find((other) => other.color === color && other.isIn === isIn);
    return first ? [{ color: from, into: first.from }] : [];
  });
  return { found, joined };
}

/** For a canvas or an image. */
export const toImageData = ({ data, width, height }: Pixels) =>
  new ImageData(new Uint8ClampedArray(data), width, height);

/** The line around everything can only be made of closed lines. */
export const closedLines = ({ shapes }: Drawing): Path[] =>
  shapes.flatMap(({ curves }) => linesAround(curves));

export const isMulticolor = (parts: { color: string }[]) => new Set(parts.map(({ color }) => color)).size > 1;

/** What the rest of the app works with: an SVG picture, and the lines in it. */
export async function readDrawing(
  drawing: Drawing,
): Promise<{ art: Art; lines: Path[]; isColored: boolean }> {
  const { shapes, width: w, height: h } = drawing;
  const { art, isColorful } = await readArt(shapesToSvg(shapes, { w, h }), { x: 0, y: 0, w, h });
  await loadArt(art);
  return {
    art,
    lines: visibleLines(shapes.map(({ curves }) => linesAround(curves))),
    isColored: isColorful || isMulticolor(shapes),
  };
}
