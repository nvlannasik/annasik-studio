import type { ColorShape, Curve } from '@jinka/core';
import { removeNodes } from '@jinka/core';
import { describe, expect, test } from 'vitest';
import { changeCurves, existing, moveShapes, nodesOf, paintShapes, withHoles } from '../src/edits';

const box = (x: number, y: number, size: number): Curve =>
  (
    [
      [x, y],
      [x + size, y],
      [x + size, y + size],
      [x, y + size],
    ] as const
  ).map(([x, y]) => ({ at: [x, y], before: [x, y], after: [x, y], isSmooth: false }));
const [BLUE, WHITE, RED] = ['#0000ff', '#ffffff', '#ff0000'];
/** A blue sign with a white O and a white I, each 20 mm. */
const sign: ColorShape[] = [
  { color: BLUE, curves: [box(0, 0, 100)] },
  { color: WHITE, curves: [box(10, 10, 20)] },
  { color: WHITE, curves: [box(60, 10, 20)] },
  { color: BLUE, curves: [box(15, 15, 10)] },
];

describe('picking shapes', () => {
  test('an O is picked with its inside, the sign without its letters', () => {
    expect(withHoles(sign, [1])).toEqual({ roots: [1], all: [1, 3] });
    expect(withHoles(sign, [0])).toEqual({ roots: [0], all: [0] });
    expect(withHoles(sign, [3, 1, 2])).toEqual({ roots: [1, 2], all: [1, 2, 3] });
  });
  test('moving leaves the others as they are', () => {
    const moved = moveShapes(sign, [1, 3], [5, -2]);
    expect(moved[3]!.curves[0]![0]!.at).toEqual([20, 13]);
    expect(moved[0]).toBe(sign[0]);
    expect(moved[2]).toBe(sign[2]);
  });
});

describe('painting shapes', () => {
  const colors = (shapes: ColorShape[]) => shapes.map(({ color }) => color);
  test('the inside of an O shows the sign, whatever color that gets', () => {
    expect(colors(paintShapes(sign, [0], RED))).toEqual([RED, WHITE, WHITE, RED]);
  });
  test('and not the color of the O', () => {
    expect(colors(paintShapes(sign, [1], RED))).toEqual([BLUE, RED, WHITE, BLUE]);
    expect(colors(paintShapes(sign, [3], RED))).toEqual([BLUE, WHITE, WHITE, RED]);
  });
});

describe('changing nodes', () => {
  test('only the curves with a picked node are changed', () => {
    const less = changeCurves(sign, ['2.0.1'], removeNodes);
    expect(less.map(({ curves }) => curves[0]!.length)).toEqual([4, 4, 3, 4]);
    expect(less[1]).toBe(sign[1]);
  });
  test('a shape without its outer line is gone, one without a hole stays', () => {
    expect(changeCurves(sign, nodesOf(sign, [1]), removeNodes)).toHaveLength(3);
    const ring: ColorShape[] = [{ color: BLUE, curves: [box(0, 0, 10), box(2, 2, 6)] }];
    expect(changeCurves(ring, ['0.1.0', '0.1.1', '0.1.2'], removeNodes)).toEqual([
      { color: BLUE, curves: [box(0, 0, 10)] },
    ]);
  });
  test('what is not there any more is not picked', () => {
    expect(existing(sign, ['0.0.3', '0.0.4', '0.1.0', '9.0.0'])).toEqual(['0.0.3']);
  });
});
