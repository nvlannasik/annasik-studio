import { dist, type Point } from './geometry';

/** A point of a curve, as in every drawing program. A handle that lies on the point itself leaves that side straight. */
export interface CurveNode {
  at: Point;
  /** The handles, as places and not as distances. */
  before: Point;
  after: Point;
  /** Both handles stay in one line, so there is no corner. */
  isSmooth: boolean;
}
/** Always closed: from the last node it goes back to the first. */
export type Curve = CurveNode[];

/** Something is a corner when it turns by more than this... */
const CORNER = Math.PI / 4;
/**
 * ...and does most of that at once. A circle turns half as much in half the distance. In a soft photo a corner takes
 * some pixels, so one has to look from further away too, in pixels. There it stands out more from a narrow bend.
 * ponytail: a corner that lost more than 2 pixels can still come out round, and is made sharp by hand.
 */
const LOOKS = [
  { from: 0, atOnce: 0.72 },
  { from: 12, atOnce: 0.76 },
  { from: 16, atOnce: 0.82 },
];
/** Two corners this near to each other, in pixels, were one... */
const CUT_OFF = 8;
/** ...unless the line turns by more than this there. */
const TURNS_BACK = (2 * Math.PI) / 3;
/** Around a corner the image has rounded the line. This many points are left out, more where one had to look from far. */
const ROUNDED = [2, 3, 4];
/** Newton steps to find where on the curve each point belongs. */
const MAX_STEPS = 8;

export const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
export const plus = (a: Point, b: Point, k = 1): Point => [a[0] + b[0] * k, a[1] + b[1] * k];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
export const unit = (v: Point): Point => {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length];
};
/** From one direction to another, 0 to pi. */
const turnOf = (a: Point, b: Point) => Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], dot(a, b)));

/**
 * A curve of few nodes along a closed line of traced points, in pixels. It may be off by about `tolerance`. Corners stay
 * sharp, and everything else is smooth.
 */
export function fitCurve(loop: Point[], tolerance: number): Curve {
  const pts = evenly(loop);
  const n = pts.length;
  const at = (i: number) => pts[((i % n) + n) % n]!;
  const reach = Math.max(2, Math.min(Math.floor(n / 4), Math.round(4 + 2 * tolerance)));
  const found = findCorners(at, n, reach);
  const corners = found.map(({ i }) => i);
  if (!corners.length) {
    // The top is where one would have put a node.
    const top = pts.reduce((best, [, y], i) => (y < pts[best]![1] ? i : best), 0);
    const along = unit(minus(at(top + 2), at(top - 2)));
    const around = Array.from({ length: n + 1 }, (_, i) => at(top + i));
    return toNodes(fit(around, along, [-along[0], -along[1]], tolerance), () => true);
  }
  const sharp = corners.map((corner, k) => {
    const [last, next] = [corners.at(k - 1)!, corners[(k + 1) % corners.length]!];
    const room = (to: number) => (((to % n) + n) % n || n) / 2;
    const { far, rounded } = found[k]!;
    return sharpen(
      at,
      corner,
      rounded,
      Math.min(far, room(corner - last)),
      Math.min(far, room(next - corner)),
    );
  });
  const pieces: Piece[] = [];
  const starts = new Set<number>();
  corners.forEach((corner, k) => {
    const end = k + 1 < corners.length ? corners[k + 1]! : corners[0]! + n;
    const line = [sharp[k]!];
    const [skipped, skippedToo] = [found[k]!, found[(k + 1) % found.length]!].map((c) => c.rounded) as Point;
    for (let i = corner + skipped; i <= end - skippedToo; i++) line.push(at(i));
    line.push(sharp[(k + 1) % corners.length]!);
    starts.add(pieces.length);
    pieces.push(...fitOpen(line, tolerance));
  });
  return toNodes(pieces, (i) => !starts.has(i));
}

/** From a node to the next: the node, its handle, the handle of the next and that node. */
export type Piece = [Point, Point, Point, Point];
export const toNodes = (pieces: Piece[], isSmooth: (i: number) => boolean): Curve =>
  pieces.map(([at, after], i) => ({ at, after, before: pieces.at(i - 1)![2], isSmooth: isSmooth(i) }));

/** About one point per pixel, because all that follows counts in points. */
function evenly(loop: Point[]): Point[] {
  const sides = loop.map((p, i) => dist(p, loop[(i + 1) % loop.length]!));
  const length = sides.reduce((a, b) => a + b, 0);
  const count = Math.max(12, Math.round(length));
  const out: Point[] = [];
  let [side, passed] = [0, 0];
  for (let k = 0; k < count; k++) {
    const goal = (k * length) / count;
    while (side < loop.length - 1 && passed + sides[side]! < goal) passed += sides[side++]!;
    const [from, to] = [loop[side]!, loop[(side + 1) % loop.length]!];
    out.push(plus(from, minus(to, from), sides[side] ? (goal - passed) / sides[side]! : 0));
  }
  return out;
}

interface Corner {
  i: number;
  /** From how far one can tell. */
  far: number;
  /** How many points beside it are not where they should be. */
  rounded: number;
}
function findCorners(at: (i: number) => Point, n: number, reach: number): Corner[] {
  const turn = (i: number, far: number) => turnOf(minus(at(i), at(i - far)), minus(at(i + far), at(i)));
  const kept: Corner[] = [];
  LOOKS.forEach(({ from, atOnce }, k) => {
    const far = Math.min(Math.floor(n / 4), Math.max(reach, from));
    const near = Math.ceil(far / 2);
    const found: { i: number; turn: number }[] = [];
    for (let i = 0; i < n; i++) {
      const [all, most] = [turn(i, far), turn(i, near)];
      if (all > CORNER && most > atOnce * all) found.push({ i, turn: most });
    }
    found.sort((a, b) => b.turn - a.turn);
    // From further away a corner that is known already would be seen a second time, beside itself.
    const room = k ? far : near;
    for (const { i } of found)
      if (kept.every((other) => Math.min((i - other.i + n) % n, (other.i - i + n) % n) > room))
        kept.push({ i, far, rounded: ROUNDED[k]! });
  });
  kept.sort((a, b) => a.i - b.i);
  // A corner that lost some more looks like two blunt ones. At the end of a thin line there are two as well, but there
  // the line turns back.
  return kept.flatMap((corner, k) => {
    const gapTo = (other: Corner) => (other.i - corner.i + n) % n;
    const [last, next] = [kept.at(k - 1)!, kept[(k + 1) % kept.length]!];
    const isPair = (a: Corner, gap: number) =>
      kept.length > 3 && gap <= CUT_OFF && turn(a.i + Math.round(gap / 2), CUT_OFF + 4) < TURNS_BACK;
    if (isPair(last, n - gapTo(last))) return [];
    const gap = gapTo(next);
    if (!isPair(corner, gap)) return [corner];
    return [
      { i: (corner.i + Math.round(gap / 2)) % n, far: LOOKS.at(-1)!.from, rounded: Math.ceil(gap / 2) + 2 },
    ];
  });
}

/** Where the lines on both sides of a corner would meet. */
function sharpen(
  at: (i: number) => Point,
  corner: number,
  rounded: number,
  before: number,
  after: number,
): Point {
  const side = (sign: 1 | -1, room: number) => {
    const line: Point[] = [];
    for (let k = rounded; k <= room; k++) line.push(at(corner + sign * k));
    return line.length > 1 ? lineThrough(line) : null;
  };
  const here = at(corner);
  const [a, b] = [side(-1, before), side(1, after)];
  if (!a || !b) return here;
  const across = a.along[0] * b.along[1] - a.along[1] * b.along[0];
  if (Math.abs(across) < 0.2) return here;
  const between = minus(b.middle, a.middle);
  const meet = plus(a.middle, a.along, (between[0] * b.along[1] - between[1] * b.along[0]) / across);
  return dist(meet, here) < (before + after) / 4 ? meet : here;
}
function lineThrough(pts: Point[]): { middle: Point; along: Point } {
  const middle: Point = [0, 1].map((i) => pts.reduce((sum, p) => sum + p[i]!, 0) / pts.length) as Point;
  let [xx, xy, yy] = [0, 0, 0];
  for (const p of pts) {
    const [x, y] = minus(p, middle);
    [xx, xy, yy] = [xx + x * x, xy + x * y, yy + y * y];
  }
  const angle = Math.atan2(2 * xy, xx - yy) / 2;
  return { middle, along: [Math.cos(angle), Math.sin(angle)] };
}

/** How far to look for the direction of a line, in points. What may be off further is judged from further away. */
const aheadFor = (tolerance: number) => Math.round(2 + 2 * tolerance);

/** From one corner to the next. Where the line leaves an end in a given direction, that one is no corner. */
export function fitOpen(pts: Point[], tolerance: number, start?: Point, end?: Point): Piece[] {
  const [from, to] = [pts[0]!, pts.at(-1)!];
  const length = dist(from, to);
  const [x, y] = unit(minus(to, from));
  // A short side that bends a little is round, a long one is not.
  const most = Math.min(tolerance, 0.35 + 0.04 * length);
  const isStraight =
    !start &&
    !end &&
    length > 0 &&
    pts.every((p) => Math.abs((p[0] - from[0]) * y - (p[1] - from[1]) * x) <= most);
  if (isStraight) return [[from, from, to, to]];
  const ahead = Math.min(aheadFor(tolerance), pts.length - 1);
  return fit(
    pts,
    start ?? unit(minus(pts[ahead]!, from)),
    end ?? unit(minus(pts.at(-1 - ahead)!, to)),
    tolerance,
  );
}

/** P. J. Schneider, "An algorithm for automatically fitting digitized curves", Graphics Gems, 1990. */
export function fit(pts: Point[], start: Point, end: Point, tolerance: number): Piece[] {
  const [from, to] = [pts[0]!, pts.at(-1)!];
  if (pts.length <= 2) {
    const third = dist(from, to) / 3;
    return [[from, plus(from, start, third), plus(to, end, third), to]];
  }
  let places = spread(pts);
  let piece = bestPiece(pts, places, start, end);
  let worst = farthest(pts, places, piece);
  for (let step = 0; step < MAX_STEPS && worst.away > tolerance && worst.away < 4 * tolerance; step++) {
    places = places.map((t, i) => closer(piece, pts[i]!, t));
    piece = bestPiece(pts, places, start, end);
    worst = farthest(pts, places, piece);
  }
  if (worst.away <= tolerance) return [piece];
  const { i } = worst;
  const near = Math.min(aheadFor(tolerance), i, pts.length - 1 - i);
  const along = unit(minus(pts[i - near]!, pts[i + near]!));
  return [
    ...fit(pts.slice(0, i + 1), start, along, tolerance),
    ...fit(pts.slice(i), [-along[0], -along[1]], end, tolerance),
  ];
}

/** Where each point lies, from 0 to 1, by the length up to it. */
function spread(pts: Point[]): number[] {
  const passed = [0];
  for (let i = 1; i < pts.length; i++) passed.push(passed[i - 1]! + dist(pts[i]!, pts[i - 1]!));
  const all = passed.at(-1)! || 1;
  return passed.map((length) => length / all);
}

/** The handles that bring the curve nearest to all the points, for the directions in which they must lie. */
function bestPiece(pts: Point[], places: number[], start: Point, end: Point): Piece {
  const [from, to] = [pts[0]!, pts.at(-1)!];
  let [c00, c01, c11, x0, x1] = [0, 0, 0, 0, 0];
  places.forEach((t, i) => {
    const s = 1 - t;
    const [b0, b1, b2, b3] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
    const [a0, a1]: [Point, Point] = [
      [start[0] * b1, start[1] * b1],
      [end[0] * b2, end[1] * b2],
    ];
    const rest = minus(pts[i]!, [
      from[0] * (b0 + b1) + to[0] * (b2 + b3),
      from[1] * (b0 + b1) + to[1] * (b2 + b3),
    ]);
    c00 += dot(a0, a0);
    c01 += dot(a0, a1);
    c11 += dot(a1, a1);
    x0 += dot(a0, rest);
    x1 += dot(a1, rest);
  });
  const all = c00 * c11 - c01 * c01;
  let [first, second] = [(x0 * c11 - x1 * c01) / all, (c00 * x1 - c01 * x0) / all];
  const length = dist(from, to);
  // Without a good answer, a third of the way is the usual guess.
  const [least, most] = [length * 1e-3, 4 * length + pts.length];
  if (!(first > least && first < most && second > least && second < most)) first = second = length / 3;
  return [from, plus(from, start, first), plus(to, end, second), to];
}

export function pointOn([a, b, c, d]: Piece, t: number): Point {
  const s = 1 - t;
  const [b0, b1, b2, b3] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
  return [a[0] * b0 + b[0] * b1 + c[0] * b2 + d[0] * b3, a[1] * b0 + b[1] * b1 + c[1] * b2 + d[1] * b3];
}
function farthest(pts: Point[], places: number[], piece: Piece) {
  let [away, at] = [0, Math.floor(pts.length / 2)];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = dist(pointOn(piece, places[i]!), pts[i]!);
    if (d > away) [away, at] = [d, i];
  }
  return { away, i: at };
}
/** One step of Newton towards the place on the curve that is nearest to the point. */
export function closer(piece: Piece, p: Point, t: number): number {
  const [a, b, c, d] = piece;
  const s = 1 - t;
  const [ab, bc, cd] = [minus(b, a), minus(c, b), minus(d, c)];
  const first = plus(plus([3 * s * s * ab[0], 3 * s * s * ab[1]], bc, 6 * s * t), cd, 3 * t * t);
  const second = plus([6 * s * (bc[0] - ab[0]), 6 * s * (bc[1] - ab[1])], minus(cd, bc), 6 * t);
  const away = minus(pointOn(piece, t), p);
  const slope = dot(first, first) + dot(away, second);
  return slope ? Math.min(1, Math.max(0, t - dot(away, first) / slope)) : t;
}

const short = (n: number) => String(Math.round(n * 1e4) / 1e4);
const pair = ([x, y]: Point) => `${short(x)} ${short(y)}`;
export const isOn = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];

/** What the `d` of an SVG path says. `parsePath` makes the lines to cut of it. */
export const toPathData = (curves: Curve[]): string =>
  curves
    .filter((curve) => curve.length)
    .map((curve) => {
      const sides = curve.map(({ at, after }, i) => {
        const next = curve[(i + 1) % curve.length]!;
        return isOn(at, after) && isOn(next.at, next.before)
          ? `L${pair(next.at)}`
          : `C${pair(after)} ${pair(next.before)} ${pair(next.at)}`;
      });
      return `M${pair(curve[0]!.at)}${sides.join('')}Z`;
    })
    .join('');
