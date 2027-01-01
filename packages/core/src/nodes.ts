import {
  type Curve,
  type CurveNode,
  closer,
  fit,
  fitCurve,
  fitOpen,
  isOn,
  minus,
  type Piece,
  plus,
  pointOn,
  toNodes,
  unit,
} from './curves';
import { type Box, bounds, dist, type Path, type Point } from './geometry';
import { type ColorShape, linesAround, placeCurve } from './shapes';

/** Where on a curve something is: between a node and the next, from 0 to 1. */
export interface CurvePlace {
  side: number;
  t: number;
  at: Point;
  /** How far it is from where one looked. */
  away: number;
}

const pieceOf = (curve: Curve, side: number): Piece => {
  const [from, to] = [curve[side]!, curve[(side + 1) % curve.length]!];
  return [from.at, from.after, to.before, to.at];
};
const isStraight = ([from, after, before, to]: Piece) => isOn(from, after) && isOn(before, to);
const straightBetween = (from: Point, to: Point): Piece => [from, from, to, to];
/** Two nodes with straight lines between them lie on each other. */
const hasArea = (curve: Curve) =>
  curve.length > 2 || (curve.length === 2 && curve.some((_, i) => !isStraight(pieceOf(curve, i))));

const SAMPLES = 16;
export function nearestOn(curve: Curve, p: Point): CurvePlace {
  let best: CurvePlace = { side: 0, t: 0, at: curve[0]!.at, away: Number.POSITIVE_INFINITY };
  const look = (piece: Piece, side: number, t: number) => {
    const at = pointOn(piece, t);
    const away = dist(at, p);
    if (away < best.away) best = { side, t, at, away };
  };
  curve.forEach((_, side) => {
    const piece = pieceOf(curve, side);
    for (let i = 0; i <= SAMPLES; i++) look(piece, side, i / SAMPLES);
  });
  const piece = pieceOf(curve, best.side);
  for (let step = 0, { t } = best; step < 8; step++) {
    t = closer(piece, p, t);
    look(piece, best.side, t);
  }
  return best;
}

/** The new one comes after node `side`. The shape stays the same. */
export function addNode(curve: Curve, side: number, t: number): Curve {
  const piece = pieceOf(curve, side);
  const at = pointOn(piece, t);
  const out = [...curve];
  let node: CurveNode = { at, before: at, after: at, isSmooth: false };
  if (!isStraight(piece)) {
    // De Casteljau: the curve is cut in two that lie on it exactly.
    const between = (a: Point, b: Point) => plus(a, minus(b, a), t);
    const [a, b, c, d] = piece;
    const [ab, bc, cd] = [between(a, b), between(b, c), between(c, d)];
    node = { at, before: between(ab, bc), after: between(bc, cd), isSmooth: true };
    const next = (side + 1) % curve.length;
    out[side] = { ...out[side]!, after: ab };
    out[next] = { ...out[next]!, before: cd };
  }
  out.splice(side + 1, 0, node);
  return out;
}

export const moveNodes = (curve: Curve, picked: ReadonlySet<number>, by: Point): Curve =>
  curve.map((node, i) =>
    picked.has(i)
      ? { ...node, at: plus(node.at, by), before: plus(node.before, by), after: plus(node.after, by) }
      : node,
  );

/** At a smooth node the other handle turns along. */
export function moveHandle(curve: Curve, i: number, which: 'before' | 'after', to: Point): Curve {
  const node = curve[i]!;
  const other = which === 'before' ? 'after' : 'before';
  const length = dist(node.at, node[other]);
  const isTurned = node.isSmooth && length > 0 && !isOn(to, node.at);
  const turned = isTurned ? plus(node.at, unit(minus(node.at, to)), length) : node[other];
  return curve.with(i, { ...node, [which]: to, [other]: turned });
}

/** A node that gets sharp keeps its handles, so nothing moves until they are. */
export function setSmooth(curve: Curve, picked: ReadonlySet<number>, isSmooth: boolean): Curve {
  return curve.map((node, i) => {
    if (!picked.has(i) || node.isSmooth === isSmooth) return node;
    if (!isSmooth) return { ...node, isSmooth };
    const { at, before, after } = node;
    const [last, next] = [curve.at(i - 1)!.at, curve[(i + 1) % curve.length]!.at];
    const [back, ahead] = [
      unit(minus(isOn(before, at) ? last : before, at)),
      unit(minus(isOn(after, at) ? next : after, at)),
    ];
    const middle = minus(ahead, back);
    // Where the line turns right back, it goes around the tip.
    const along = Math.hypot(...middle) > 1e-6 ? unit(middle) : ([-ahead[1], ahead[0]] as Point);
    const reach = (handle: Point, neighbor: Point) =>
      isOn(handle, at) ? dist(at, neighbor) / 3 : dist(at, handle);
    return {
      at,
      before: plus(at, along, -reach(before, last)),
      after: plus(at, along, reach(after, next)),
      isSmooth,
    };
  });
}

/** So many sides from a node on. */
interface Run {
  from: number;
  sides: number;
}
/** From the first to the last of some nodes, in order. Between only two, it is the shorter way. */
function runsOf(curve: Curve, picked: ReadonlySet<number>): Run[] {
  const n = curve.length;
  const nodes = [...picked].sort((a, b) => a - b);
  if (nodes.length === 2) {
    const [a, b] = nodes as [number, number];
    const ways: Run[] = [
      { from: a, sides: b - a },
      { from: b, sides: n - b + a },
    ];
    const isBeside = ways.find(({ sides }) => sides === 1);
    const lengthOf = ({ from, sides }: Run) => {
      const pts = pointsOn(curve, { from, sides }, () => SAMPLES);
      return pts.reduce((sum, p, i) => sum + (i ? dist(p, pts[i - 1]!) : 0), 0);
    };
    return [isBeside ?? ways.sort((a, b) => lengthOf(a) - lengthOf(b))[0]!];
  }
  return nodes.flatMap((from) => {
    if (picked.has((from + n - 1) % n)) return [];
    let sides = 0;
    while (picked.has((from + sides + 1) % n)) sides++;
    return sides ? [{ from, sides }] : [];
  });
}
/** The first and the last ones are nodes. */
function pointsOn(curve: Curve, { from, sides }: Run, countOf: (piece: Piece) => number): Point[] {
  const pts: Point[] = [curve[from]!.at];
  for (let k = 0; k < sides; k++) {
    const piece = pieceOf(curve, (from + k) % curve.length);
    const count = countOf(piece);
    for (let i = 1; i <= count; i++) pts.push(pointOn(piece, i / count));
  }
  return pts;
}
/**
 * Puts other pieces in place of some runs. What lies between them stays, and so do the ends of the runs. null when
 * nothing with an area is left.
 */
function rebuilt(curve: Curve, runs: (Run & { pieces: Piece[] })[], areSharp = false): Curve | null {
  const n = curve.length;
  const inner = new Set(
    runs.flatMap(({ from, sides }) => Array.from({ length: sides - 1 }, (_, i) => (from + i + 1) % n)),
  );
  const sharp = new Set(areSharp ? runs.flatMap(({ from, sides }) => [from, (from + sides) % n]) : []);
  const isSmooth: boolean[] = [];
  const pieces = curve.flatMap((node, i) => {
    if (inner.has(i)) return [];
    const made = runs.find(({ from }) => from === i)?.pieces ?? [pieceOf(curve, i)];
    isSmooth.push(node.isSmooth && !sharp.has(i), ...made.slice(1).map(() => true));
    return made;
  });
  const next = toNodes(pieces, (i) => isSmooth[i]!);
  return hasArea(next) ? next : null;
}

/** null when nothing with an area is left. */
export function removeNodes(curve: Curve, picked: ReadonlySet<number>): Curve | null {
  const n = curve.length;
  const kept = [...curve.keys()].filter((i) => !picked.has(i));
  if (kept.length < 2) return null;
  const runs = kept.flatMap((from, k) => {
    const sides = (kept[(k + 1) % kept.length]! - from + n) % n;
    if (sides === 1) return [];
    const old = Array.from({ length: sides }, (_, i) => pieceOf(curve, (from + i) % n));
    const [first, last] = [old[0]!, old.at(-1)!];
    if (old.every(isStraight)) return [{ from, sides, pieces: [straightBetween(first[0], last[3])] }];
    const pts = pointsOn(curve, { from, sides }, () => SAMPLES);
    const away = (from: Point, ...to: Point[]) => unit(minus(to.find((p) => !isOn(p, from)) ?? from, from));
    const [start, end] = [away(...first), away(last[3], last[2], last[1], last[0])];
    return [{ from, sides, pieces: fit(pts, start, end, Number.POSITIVE_INFINITY) }];
  });
  return rebuilt(curve, runs);
}

/** Makes one straight line of what is between picked nodes. */
export function straighten(curve: Curve, picked: ReadonlySet<number>): Curve {
  if (picked.size === curve.length && curve.length > 2)
    return curve.map(({ at }) => ({ at, before: at, after: at, isSmooth: false }));
  const runs = runsOf(curve, picked).map((run) => {
    const [from, to] = [curve[run.from]!, curve[(run.from + run.sides) % curve.length]!];
    return { ...run, pieces: [straightBetween(from.at, to.at)] };
  });
  return runs.length ? (rebuilt(curve, runs, true) ?? curve) : curve;
}

/** Each time at least this share of the nodes goes, so that one can see it. */
const LESS = 0.2;
const FIRST_TOLERANCE = 1;
const MORE = 1.3;
/** A whole shape never gets further off than this, in pixels and as a share of the way around it. */
const MOST = { pixels: 16, share: 1 / 40 };

/**
 * Draws picked parts again with fewer nodes, so what was rough gets smooth. Of a whole shape the corners stay. `scale`
 * is the size of a pixel in mm, as for `shapesOf`.
 */
export function soften(curve: Curve, picked: ReadonlySet<number>, scale: number): Curve {
  const inPixels = (run: Run) =>
    pointsOn(curve, run, ([a, b, c, d]) =>
      Math.max(4, Math.ceil((dist(a, b) + dist(b, c) + dist(c, d)) / scale)),
    ).map(([x, y]): Point => [x / scale, y / scale]);
  const fewer = (count: number) => Math.floor(count * (1 - LESS));

  if (picked.size === curve.length) {
    const pts = inPixels({ from: 0, sides: curve.length }).slice(1);
    const length = pts.reduce((sum, p, i) => sum + dist(p, pts.at(i - 1)!), 0);
    const most = Math.min(MOST.pixels, MOST.share * length);
    for (let tolerance = FIRST_TOLERANCE; tolerance <= most; tolerance *= MORE) {
      const next = fitCurve(pts, tolerance);
      if (next.length <= fewer(curve.length) && hasArea(next)) return placeCurve(next, [0, 0], scale);
    }
    return curve;
  }
  const runs = runsOf(curve, picked).flatMap((run) => {
    if (run.sides < 2) return [];
    const pts = inPixels(run);
    const [first, last] = [curve[run.from]!, curve[(run.from + run.sides) % curve.length]!];
    const along = (node: CurveNode, handle: Point) =>
      node.isSmooth && !isOn(node.at, handle) ? unit(minus(handle, node.at)) : undefined;
    const ends = [along(first, first.after), along(last, last.before)] as const;
    for (let tolerance = FIRST_TOLERANCE; ; tolerance *= MORE) {
      const made = fitOpen(pts, tolerance, ...ends);
      if (made.length - 1 > fewer(run.sides - 1)) continue;
      const back = ([x, y]: Point): Point => [x * scale, y * scale];
      const pieces = made.map(([a, b, c, d]): Piece => [back(a), back(b), back(c), back(d)]);
      // Dividing and multiplying again must not move the ends.
      pieces[0]![0] = first.at;
      pieces.at(-1)![3] = last.at;
      return [{ ...run, pieces: pieces.map(asStraight) }];
    }
  });
  return runs.length ? (rebuilt(curve, runs) ?? curve) : curve;
}
/** Only a handle that lies exactly on its node makes a straight line. */
const asStraight = ([a, b, c, d]: Piece): Piece =>
  dist(a, b) < 1e-9 && dist(c, d) < 1e-9 ? straightBetween(a, d) : [a, b, c, d];

/** Where a shape lies among the others. */
export interface Stacked {
  /** The shape right below all of it, or -1. */
  below: number;
  /** What shows through it, such as the inside of an O, and all that lies in there. They belong to it. */
  holes: number[];
  /** It is there for what lies on it, such as a sign, or a band with a line of text. */
  isBase: boolean;
}
/** A letter has two holes at most, such as B, 8 and &. */
const MOST_HOLES = 2;

export function stackOf(shapes: ColorShape[]): Stacked[] {
  const lines = shapes.map(({ curves }) => linesAround(curves));
  const boxes: Box[] = lines.map((all) => bounds(all));
  const isIn = (k: number, [x, y]: Point) => {
    const { x: left, y: top, w, h } = boxes[k]!;
    return x >= left && x <= left + w && y >= top && y <= top + h && isBetween(lines[k]!, [x, y]);
  };
  const below = shapes.map(({ curves }, i) => {
    const pts = (curves[0] ?? []).map(({ at }) => at);
    for (let k = i - 1; k >= 0; k--) if (pts.filter((p) => isIn(k, p)).length > pts.length / 2) return k;
    return -1;
  });
  const on = (k: number) => below.flatMap((under, i) => (under === k ? i : []));
  const isHole = (i: number) => {
    const under = below[below[i]!];
    return under !== undefined && under >= 0 && shapes[under]!.color === shapes[i]!.color;
  };
  const all = (k: number): number[] => on(k).flatMap((i) => [i, ...all(i)]);
  return shapes.map((_, k) => ({
    below: below[k]!,
    holes: on(k)
      .filter(isHole)
      .flatMap((i) => [i, ...all(i)])
      .sort((a, b) => a - b),
    isBase: on(k).length > MOST_HOLES || on(k).some((i) => !isHole(i)),
  }));
}
/** By the even-odd rule, as the shapes are filled. */
function isBetween(lines: Path[], [x, y]: Point): boolean {
  let isIn = false;
  for (const { pts } of lines)
    pts.forEach(([bx, by], i) => {
      const [ax, ay] = pts.at(i - 1)!;
      if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) isIn = !isIn;
    });
  return isIn;
}
