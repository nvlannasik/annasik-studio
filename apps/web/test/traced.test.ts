import { describe, expect, test } from 'vitest';
import { choose, cleanColors, firstSpec, heightOf, pixelsOf, speckOf } from '../src/traced';

const spec = firstSpec(800, 600);

describe('the size of a traced photo', () => {
  test('follows the shape in the photo until a height is given', () => {
    expect(heightOf(spec)).toBe(75);
    expect(heightOf({ ...spec, width: 300 })).toBe(225);
    expect(heightOf({ ...spec, width: 300, ratio: 0.5 })).toBe(150);
  });
  test('gets enough pixels, but not too many', () => {
    expect(pixelsOf(spec)).toEqual([2000, 1500]);
    expect(pixelsOf({ ...spec, ratio: 2 })).toEqual([1000, 2000]);
    expect(pixelsOf(firstSpec(200, 100))).toEqual([600, 300]);
  });
  test('tells what a speck is', () => {
    expect(speckOf(spec)).toBe(0.5);
    expect(speckOf({ ...spec, width: 300 })).toBe(1.5);
    expect(speckOf({ ...spec, speck: 3 })).toBe(3);
  });
});

describe('the colors of a traced photo', () => {
  test('in bad light white is still white, black is black, and the others get lighter', () => {
    expect(cleanColors(['#babab5', '#1a3a6c', '#232229'])).toEqual(['#ffffff', '#245098', '#000000']);
  });
  test('without any white nothing gets lighter', () => {
    expect(cleanColors(['#fac81e', '#d73228'])).toEqual(['#fac81e', '#d73228']);
    expect(cleanColors(['#50504e', '#601010'])).toEqual(['#50504e', '#601010']);
    expect(cleanColors([])).toEqual([]);
  });
  test('the paper is left out by itself, and can be brought back', () => {
    const palette = ['#f8f8f8', '#cb2c2a', '#232229'];
    const isIn = (to: Partial<typeof spec>, isPaper: boolean) =>
      choose(palette, { ...spec, ...to }, isPaper).found.map((color) => color.isIn);
    expect(isIn({}, true)).toEqual([false, true, true]);
    expect(isIn({}, false)).toEqual([true, true, true]);
    expect(isIn({ skipped: [] }, true)).toEqual([true, true, true]);
    expect(isIn({ skipped: ['#cb2c2a'] }, true)).toEqual([true, false, true]);
  });
  test('two colors that are made the same become one', () => {
    const palette = ['#dcdcda', '#c8c8c4', '#2c5493', '#142b6b'];
    const colors = { '#c8c8c4': '#ffffff', '#2c5493': '#0000ff', '#142b6b': '#0000ff' };
    expect(choose(palette, { ...spec, colors }, false).joined).toEqual([
      { color: '#c8c8c4', into: '#dcdcda' },
      { color: '#142b6b', into: '#2c5493' },
    ]);
  });
  test('but not when only one of them is left out', () => {
    const palette = ['#dcdcda', '#c8c8c4'];
    const colors = { '#c8c8c4': '#ffffff' };
    expect(choose(palette, { ...spec, colors }, false).joined).toHaveLength(1);
    expect(choose(palette, { ...spec, colors, skipped: ['#dcdcda'] }, false).joined).toEqual([]);
  });
});
