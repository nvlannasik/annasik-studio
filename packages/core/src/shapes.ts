import {
  ClipperD,
  ClipType,
  EndType,
  FillRule,
  inflatePathsD,
  JoinType,
  type PathD,
  PolyTreeD,
} from 'clipper2-ts';
import { type Curve, type CurveNode, fitCurve, toPathData } from './curves';
import { type Box, bounds, dist, type Path, type Point } from './geometry';
import type { Separation } from './separate';
import { parsePath } from './svgPath';
import { smoothField, traceField } from './trace';

/** One color in one place. The first curve goes around it, any others are holes in it. */
export interface LabelShape {
  /** The number of its color in the palette, counted from 1. */
  label: number;
  curves: Curve[];
}
/** One that has got its color, as #rrggbb. */
export interface ColorShape {
  color: string;
  curves: Curve[];
}
export interface ShapeOptions {
  /** Size of a pixel in mm. */
  scale: number;
  /** How far a curve may be from the traced line, in pixels. More is smoother. */
  tolerance: number;
  /** Labels that are left out, such as the paper around a drawing. */
  skipped: number[];
}

/** How far a shape goes on below one that is drawn later, in pixels. */
const BELOW = 6;
/** It stays this far from where it would show on the other side. */
const CLEAR = 3;

interface Area {
  label: number;
  /** In pixels, the last ones included. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * The shapes that a picture in flat colors is made of, in mm, from the lowest to the uppermost. A letter lies on the
 * box behind it, so without the letter the box is whole.
 */
export function shapesOf({ labels, width, height }: Separation, o: ShapeOptions): LabelShape[] {
  const { areas, areaAt } = findAreas(labels, width, height, o.skipped);
  // What is around another one always reaches further on every side.
  const size = (a: Area) => (a.x1 - a.x0 + 1) * (a.y1 - a.y0 + 1);
  const order = areas.map((_, i) => i).sort((a, b) => size(areas[b]!) - size(areas[a]!));
  /** Counted from 1. 0 is where nothing is. */
  const rankOf = new Int32Array(areas.length + 1);
  order.forEach((area, rank) => {
    rankOf[area + 1] = rank + 1;
  });

  return order.flatMap((index, k) => {
    const { label, ...area } = areas[index]!;
    const pad = BELOW + CLEAR + 2;
    const [left, top] = [Math.max(0, area.x0 - pad), Math.max(0, area.y0 - pad)];
    const w = Math.min(width - 1, area.x1 + pad) - left + 1;
    const h = Math.min(height - 1, area.y1 + pad) - top + 1;
    const own = k + 1;
    const ranks = new Int32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) ranks[y * w + x] = rankOf[areaAt[(y + top) * width + x + left]!]!;

    const isOwn = ranks.map((rank) => Number(rank === own));
    const outside = spread(
      w,
      h,
      Number.POSITIVE_INFINITY,
      (i) => ranks[i] !== own,
      (i) => {
        const x = i % w;
        return ranks[i] !== own && (x === 0 || x === w - 1 || i < w || i >= w * (h - 1));
      },
    );
    const below = spread(
      w,
      h,
      BELOW,
      (i) => ranks[i]! > own,
      (i) => isOwn[i] === 1,
    );
    const seen = spread(
      w,
      h,
      CLEAR,
      () => true,
      (i) => ranks[i]! < own,
    );
    const values = Float32Array.from(isOwn, (own, i) =>
      own || (ranks[i]! > 0 && !seen[i] && (!outside[i] || below[i])) ? 1 : 0,
    );

    const curves = traceField(smoothField({ values, width: w, height: h }), 0.5).map(({ pts }) =>
      // The lines count from the middle of the first pixel.
      placeCurve(fitCurve(pts, o.tolerance), [left + 0.5, top + 0.5], o.scale),
    );
    return curves.length ? [{ label, curves }] : [];
  });
}

/** Moved first, and then made larger. */
export const placeCurve = (curve: Curve, [dx, dy]: Point, scale: number): Curve => {
  const move = ([x, y]: Point): Point => [(x + dx) * scale, (y + dy) * scale];
  return curve.map(
    ({ at, before, after, isSmooth }): CurveNode => ({
      at: move(at),
      before: move(before),
      after: move(after),
      isSmooth,
    }),
  );
};

/** All that hangs together in one color. `areaAt` tells for each pixel which it is, counted from 1. */
function findAreas(labels: Uint8Array, width: number, height: number, skipped: number[]) {
  const isLeftOut = new Uint8Array(256);
  for (const label of [0, ...skipped]) isLeftOut[label] = 1;
  const areas: Area[] = [];
  const areaAt = new Int32Array(labels.length);
  for (let start = 0; start < labels.length; start++) {
    const label = labels[start]!;
    if (areaAt[start] || isLeftOut[label]) continue;
    const area: Area = { label, x0: width, y0: height, x1: 0, y1: 0 };
    const number = areas.push(area);
    const waiting = [start];
    areaAt[start] = number;
    while (waiting.length) {
      const i = waiting.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      if (x < area.x0) area.x0 = x;
      if (x > area.x1) area.x1 = x;
      if (y < area.y0) area.y0 = y;
      if (y > area.y1) area.y1 = y;
      const visit = (j: number) => {
        if (areaAt[j] || labels[j] !== label) return;
        areaAt[j] = number;
        waiting.push(j);
      };
      if (x > 0) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (y > 0) visit(i - width);
      if (y < height - 1) visit(i + width);
    }
  }
  return { areas, areaAt };
}

/** 1 for every pixel within so many steps of where it starts, only passing through what `isOpen`. */
function spread(
  w: number,
  h: number,
  steps: number,
  isOpen: (i: number) => boolean,
  isStart: (i: number) => boolean,
): Uint8Array {
  const reached = new Uint8Array(w * h);
  let edge: number[] = [];
  for (let i = 0; i < reached.length; i++)
    if (isStart(i)) {
      reached[i] = 1;
      edge.push(i);
    }
  for (let step = 0; step < steps && edge.length; step++) {
    const next: number[] = [];
    for (const i of edge) {
      const x = i % w;
      const y = (i - x) / w;
      for (let ny = Math.max(0, y - 1); ny <= y + 1 && ny < h; ny++)
        for (let nx = Math.max(0, x - 1); nx <= x + 1 && nx < w; nx++) {
          const j = ny * w + nx;
          if (reached[j] || !isOpen(j)) continue;
          reached[j] = 1;
          next.push(j);
        }
    }
    edge = next;
  }
  return reached;
}

/** As fine as the lines of an SVG file. */
const FLATTEN_MM = 0.02;
/** Decimals kept in mm. */
const PRECISION = 4;
/** A line that is this near to the edge of a shape above it would be cut twice. */
const SAME_MM = 0.05;
/** Where two lines lie almost on each other, pieces like this are left. Nobody can see them. */
const SHRED_MM = 0.5;
const doTouch = (a: Box, b: Box) =>
  a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;

/** The lines around shapes that lie on each other, from the lowest to the uppermost, without what is hidden. */
export function visibleLines(shapes: Path[][]): Path[] {
  const boxes = shapes.map((lines) => bounds(lines));
  return shapes.flatMap((lines, k) =>
    lines.flatMap((line) => {
      const box = bounds([line]);
      const above = shapes.slice(k + 1).filter((_, i) => doTouch(box, boxes[k + 1 + i]!));
      if (!above.length) return [line];
      const clipper = new ClipperD(PRECISION);
      const toLoop = ({ pts }: Path): PathD => pts.map(([x, y]) => ({ x, y }));
      const loop = toLoop(line);
      clipper.addOpenSubjectPaths([[...loop, loop[0]!]]);
      clipper.addClipPaths(
        inflatePathsD(above.flat().map(toLoop), SAME_MM, JoinType.Miter, EndType.Polygon, 2, PRECISION),
      );
      const open: PathD[] = [];
      clipper.execute(ClipType.Difference, FillRule.NonZero, new PolyTreeD(), open);
      const pieces = open.map((piece) => piece.map(({ x, y }): Point => [x, y]));
      const lengthOf = (pts: Point[]) => pts.reduce((sum, p, i) => sum + (i ? dist(p, pts[i - 1]!) : 0), 0);
      const all = lengthOf([...line.pts, line.pts[0]!]);
      if (pieces.reduce((sum, pts) => sum + lengthOf(pts), 0) > all - 0.01) return [line];
      // The line starts somewhere, and that is no reason to lift the blade.
      const first = line.pts[0]!;
      const isAt = (p: Point | undefined) => p !== undefined && dist(p, first) < 0.01;
      const ending = pieces.findIndex((pts) => isAt(pts.at(-1)) || isAt(pts[0]));
      const starting = pieces.findLastIndex((pts) => isAt(pts[0]) || isAt(pts.at(-1)));
      if (ending >= 0 && starting > ending) {
        const [b] = pieces.splice(starting, 1);
        const a = pieces[ending]!;
        pieces[ending] = [
          ...(isAt(a.at(-1)) ? a : a.toReversed()),
          ...(isAt(b![0]) ? b! : b!.toReversed()).slice(1),
        ];
      }
      return pieces.filter((pts) => lengthOf(pts) > SHRED_MM).map((pts) => ({ closed: false, pts }));
    }),
  );
}

/** The lines around a shape, as the blade goes. */
export const linesAround = (curves: Curve[]): Path[] => parsePath(toPathData(curves), FLATTEN_MM);

/** An SVG file of colored shapes in mm, as they lie on each other, `scale` times as large. */
export function shapesToSvg(shapes: ColorShape[], { w, h }: Pick<Box, 'w' | 'h'>, scale = 1): string {
  const paths = shapes.map(
    ({ color, curves }) => `<path fill-rule="evenodd" fill="${color}" d="${toPathData(curves)}"/>`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}mm" height="${h * scale}mm" viewBox="0 0 ${w} ${h}">${paths.join('')}</svg>\n`;
}
