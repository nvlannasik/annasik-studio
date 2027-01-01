import { describe, expect, test } from 'vitest';
import {
  addNode,
  bounds,
  type ColorShape,
  type Curve,
  type CurveNode,
  dist,
  linesAround,
  moveHandle,
  moveNodes,
  nearestOn,
  type Point,
  removeNodes,
  setSmooth,
  soften,
  stackOf,
  straighten,
} from '../src';

const corner = (x: number, y: number): CurveNode => ({
  at: [x, y],
  before: [x, y],
  after: [x, y],
  isSmooth: false,
});
const polygon = (...pts: Point[]): Curve => pts.map(([x, y]) => corner(x, y));
const box = (x: number, y: number, w: number, h: number) =>
  polygon([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
/** With as many nodes as asked for. */
function circle(cx: number, cy: number, r: number, count = 4): Curve {
  const reach = (4 / 3) * Math.tan(Math.PI / (2 * count)) * r;
  return Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * i) / count;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const at: Point = [cx + r * c, cy + r * s];
    return {
      at,
      before: [at[0] + reach * s, at[1] - reach * c],
      after: [at[0] - reach * s, at[1] + reach * c],
      isSmooth: true,
    };
  });
}
const ptsOf = (curve: Curve) => linesAround([curve])[0]!.pts;
/** How far it is from a circle at most. */
const offCircle = (curve: Curve, [cx, cy]: Point, r: number) =>
  Math.max(...ptsOf(curve).map(([x, y]) => Math.abs(Math.hypot(x - cx, y - cy) - r)));
const all = (curve: Curve) => new Set(curve.keys());
/** A box of 100 by 50 whose upper side is a saw of so many teeth, as from a bad photo. */
const jagged = (teeth: number, high: number): Curve => [
  ...polygon([0, 0]),
  ...Array.from({ length: teeth }, (_, i) => corner(((i + 1) * 100) / (teeth + 1), i % 2 ? high : -high)),
  ...polygon([100, 0], [100, 50], [0, 50]),
];

describe('adding a node', () => {
  test('changes nothing about the shape', () => {
    const round = circle(50, 50, 20);
    const near = nearestOn(round, [80, 80]);
    expect(near.away).toBeCloseTo(Math.hypot(30, 30) - 20, 1);
    const more = addNode(round, near.side, near.t);
    expect(more).toHaveLength(5);
    expect(more[near.side + 1]!.isSmooth).toBe(true);
    expect(dist(more[near.side + 1]!.at, near.at)).toBeLessThan(0.001);
    expect(offCircle(more, [50, 50], 20)).toBeLessThan(0.03);
  });
  test('on a straight line it is a corner, and the line stays straight', () => {
    const near = nearestOn(box(0, 0, 100, 50), [30, 4]);
    expect(near).toMatchObject({ side: 0 });
    expect(near.away).toBeCloseTo(4, 3);
    expect(near.at[0]).toBeCloseTo(30, 2);
    const more = addNode(box(0, 0, 100, 50), near.side, near.t);
    expect(more[1]).toEqual(corner(...near.at));
    // Also on the line that closes it.
    const last = nearestOn(box(0, 0, 100, 50), [-3, 25]);
    expect(last.side).toBe(3);
    expect(addNode(box(0, 0, 100, 50), 3, last.t)[4]!.at[0]).toBeCloseTo(0, 6);
  });
});

describe('moving', () => {
  test('a node takes its handles along, and nothing else', () => {
    const round = circle(50, 50, 20);
    const moved = moveNodes(round, new Set([1]), [3, -2]);
    expect(moved[1]!.at).toEqual([53, 68]);
    expect(moved[1]!.after[0] - round[1]!.after[0]).toBeCloseTo(3, 9);
    expect(moved[0]).toBe(round[0]);
  });
  test('the other handle of a smooth node turns along and keeps its length', () => {
    const round = circle(0, 0, 10);
    const before = dist(round[0]!.at, round[0]!.before);
    const { at, before: other } = moveHandle(round, 0, 'after', [14, 3])[0]!;
    expect(dist(at, other)).toBeCloseTo(before, 9);
    expect((other[0] - 10) / (other[1] - 0)).toBeCloseTo(4 / 3, 9);
    expect(other[0]).toBeLessThan(10);
  });
  test('at a corner it stays', () => {
    const sharp = setSmooth(circle(0, 0, 10), new Set([0]), false);
    expect(moveHandle(sharp, 0, 'after', [14, 3])[0]!.before).toEqual(sharp[0]!.before);
  });
});

describe('sharp or smooth', () => {
  test('a corner that gets smooth gets handles in one line', () => {
    const [node] = setSmooth(box(0, 0, 90, 90), new Set([0]), true);
    expect(node!.isSmooth).toBe(true);
    const [b, a] = [node!.before, node!.after];
    expect(b[0] * a[1] - b[1] * a[0]).toBeCloseTo(0, 9);
    expect(Math.hypot(...a)).toBeCloseTo(30, 9);
    // From the left side, which comes up, to the upper one, which goes right.
    expect(a[0]).toBeGreaterThan(0);
    expect(a[1]).toBeLessThan(0);
  });
  test('a smooth node that gets sharp looks the same until a handle is moved', () => {
    const round = circle(0, 0, 10);
    const sharp = setSmooth(round, new Set([2]), false);
    expect(sharp[2]).toEqual({ ...round[2], isSmooth: false });
  });
});

describe('removing nodes', () => {
  test('a circle stays nearly a circle', () => {
    const rest = removeNodes(circle(0, 0, 10, 8), new Set([1, 3, 5, 7]))!;
    expect(rest).toHaveLength(4);
    expect(offCircle(rest, [0, 0], 10)).toBeLessThan(0.05);
  });
  test('without a corner its neighbors are joined by a straight line', () => {
    expect(removeNodes(box(0, 0, 10, 10), new Set([1]))).toEqual(polygon([0, 0], [10, 10], [0, 10]));
  });
  test('what has no area any more is gone', () => {
    expect(removeNodes(box(0, 0, 10, 10), new Set([1, 2]))).toBeNull();
    expect(removeNodes(circle(0, 0, 10), new Set([0, 1, 2]))).toBeNull();
    expect(removeNodes(circle(0, 0, 10), new Set([0, 1, 2, 3]))).toBeNull();
  });
});

describe('making a line straight', () => {
  test('a rough edge between two nodes becomes one line', () => {
    const rough = jagged(7, 1);
    // Only its ends are picked: the way between them that is shorter counts.
    expect(straighten(rough, new Set([0, 8]))).toEqual(box(0, 0, 100, 50));
    expect(straighten(rough, new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]))).toEqual(box(0, 0, 100, 50));
  });
  test('also over the start of the curve', () => {
    const rough = jagged(3, 1);
    const turned = [...rough.slice(2), ...rough.slice(0, 2)];
    const straight = straighten(turned, new Set([5, 2]));
    expect(straight).toHaveLength(4);
    expect(bounds(linesAround([straight]))).toEqual({ x: 0, y: 0, w: 100, h: 50 });
  });
  test('a round side becomes a chord, and the other sides stay round', () => {
    const round = circle(0, 0, 10);
    const cut = straighten(round, new Set([0, 1]));
    expect(cut).toHaveLength(4);
    expect(cut[0]!.after).toEqual(cut[0]!.at);
    expect(cut[1]!.before).toEqual(cut[1]!.at);
    expect(cut[0]!.isSmooth).toBe(false);
    expect(cut[0]!.before).toEqual(round[0]!.before);
  });
  test('all of it becomes a polygon', () => {
    expect(straighten(circle(0, 0, 10), all(circle(0, 0, 10))).map(({ at }) => at)).toEqual(
      circle(0, 0, 10).map(({ at }) => at),
    );
  });
  test('one node alone, or too little left, changes nothing', () => {
    const square = box(0, 0, 10, 10);
    expect(straighten(square, new Set([1]))).toBe(square);
    expect(straighten(square, new Set([0, 1, 2]))).toHaveLength(3);
    const triangle = polygon([0, 0], [10, 0], [0, 10]);
    expect(straighten(triangle, new Set([0, 1]))).toHaveLength(3);
  });
});

describe('softening', () => {
  test('takes away some nodes each time, and the corners of a whole shape stay', () => {
    let rough = jagged(15, 0.3);
    const counts = [rough.length];
    for (let i = 0; i < 6; i++) {
      rough = soften(rough, all(rough), 0.05);
      counts.push(rough.length);
    }
    expect(counts[1]).toBeLessThan(counts[0]!);
    expect(counts.at(-1)).toBe(4);
    const { x, y, w, h } = bounds(linesAround([rough]));
    for (const [found, real] of [
      [x, 0],
      [y, 0],
      [w, 100],
      [h, 50],
    ])
      expect(Math.abs(found! - real!)).toBeLessThan(0.5);
  });
  test('a picked part gets smooth, and the rest is not touched', () => {
    const rough = jagged(9, 2);
    const soft = soften(rough, new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), 0.05);
    expect(soft.length).toBeLessThan(rough.length);
    expect(soft.slice(-3)).toEqual([expect.objectContaining({ at: [100, 0] }), ...rough.slice(-2)]);
    expect(soft[0]!.at).toEqual([0, 0]);
    expect(soft.slice(1, -3).every(({ isSmooth }) => isSmooth)).toBe(true);
  });
  test('a circle with too many nodes gets fewer, and stays round', () => {
    const many = circle(0, 0, 10, 40);
    const soft = soften(many, all(many), 0.05);
    expect(soft.length).toBeLessThanOrEqual(32);
    expect(offCircle(soft, [0, 0], 10)).toBeLessThan(0.2);
  });
  test('what cannot be simpler stays as it is', () => {
    const square = box(0, 0, 10, 10);
    expect(soften(square, all(square), 0.05)).toBe(square);
    expect(soften(square, new Set([0, 1]), 0.05)).toBe(square);
  });
});

describe('what lies on what', () => {
  const shape = (color: string, curve: Curve): ColorShape => ({ color, curves: [curve] });
  const [BLUE, WHITE] = ['#0000ff', '#ffffff'];
  test('the inside of an O belongs to it, a letter does not belong to the sign', () => {
    const sign = [
      shape(BLUE, box(0, 0, 100, 50)),
      shape(WHITE, circle(20, 25, 10)),
      shape(WHITE, box(60, 10, 10, 30)),
      shape(BLUE, circle(20, 25, 5)),
      shape(WHITE, circle(20, 25, 2)),
    ];
    const stack = stackOf(sign);
    expect(stack.map(({ below }) => below)).toEqual([-1, 0, 0, 1, 3]);
    expect(stack.map(({ holes }) => holes)).toEqual([[], [3, 4], [], [4], []]);
    expect(stack.map(({ isBase }) => isBase)).toEqual([true, false, false, false, false]);
  });
  test('a band on a sign is the ground of the words on it, which have the color of the sign', () => {
    const letters = [10, 20, 30].map((x) => shape(BLUE, box(x, 12, 5, 6)));
    const band = [shape(BLUE, box(0, 0, 50, 40)), shape(WHITE, box(1, 10, 48, 10))];
    expect(stackOf([...band, ...letters])[1]!.isBase).toBe(true);
    // A B has as many holes as a band with two letters.
    expect(stackOf([...band, ...letters.slice(1)])[1]!.isBase).toBe(false);
  });
  test('a neighbor that only goes on a little below is not below', () => {
    const flag = [shape(BLUE, box(0, 0, 50.5, 40)), shape(WHITE, box(50, 0, 50, 40))];
    expect(stackOf(flag).map(({ below }) => below)).toEqual([-1, -1]);
  });
  test('an open hole is no part of what is around it', () => {
    const ring = { color: BLUE, curves: [circle(0, 0, 20), circle(0, 0, 10)] };
    expect(stackOf([ring, shape(WHITE, circle(0, 0, 5))])[1]!.below).toBe(-1);
  });
});
