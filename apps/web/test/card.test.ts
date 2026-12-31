import { bounds, footprint, type Path } from '@jinka/core';
import { expect, test } from 'vitest';
import { cover, NEW_CARD, pageOf, paperOf, photoPlace, resizeCard, safeOf } from '../src/card';
import { onSameLine } from '../src/textLines';
import type { DesignObject } from '../src/useDesign';

const box = (w: number, h: number): Path[] => [
  {
    closed: true,
    pts: [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ],
  },
];
const object = (across: number, along: number, width: number, height: number): DesignObject => ({
  id: 1,
  file: '',
  notes: [],
  paths: box(width, height),
  box: { x: 0, y: 0, w: width, h: height },
  width,
  height,
  rotate: 0,
  across,
  along,
});
const upright = { ...NEW_CARD, width: 54, height: 85.6 };

test('a page is the card with bleed around it, and the safe part lies inside', () => {
  expect(pageOf(NEW_CARD)).toEqual({ w: 89.6, h: 58 });
  expect(safeOf(NEW_CARD)).toEqual({ x: 5, y: 5, w: 79.6, h: 48 });
});

test('the middle of the card stays the middle when its size changes', () => {
  const logo = object(39.8, 24, 10, 10);
  const [moved] = resizeCard([logo], NEW_CARD, upright);
  expect(moved).toMatchObject({ across: 24, along: 39.8, width: 10, height: 10 });
});
test('nothing ends up below zero on a smaller card', () => {
  const [moved] = resizeCard([object(1, 1, 10, 10)], NEW_CARD, { ...NEW_CARD, width: 40 });
  expect(moved).toMatchObject({ across: 0, along: 1 });
});
test('what covers the card still covers it when the card is turned', () => {
  const [background] = resizeCard([cover(object(7, 3, 10, 10), NEW_CARD)], NEW_CARD, upright);
  expect(footprint(background!)).toEqual({ x: 0, y: 0, w: 58, h: 89.6 });
  expect(bounds(background!.paths)).toMatchObject({ w: 58, h: 89.6 });
});
test('covering keeps the picture and forgets the turn and the round corners', () => {
  const photo = { data: Uint8Array.of(1), zoom: 2, x: 0.5, y: 0.5 };
  const covered = cover({ ...object(7, 3, 10, 10), rotate: 30, photo }, NEW_CARD);
  expect(covered).toMatchObject({ rotate: 0, across: 0, along: 0, width: 89.6, height: 58, photo });
  expect(covered.shape).toEqual({ kind: 'box', radius: 0, isLocked: false });
});

test('a picture fills its frame without being stretched', () => {
  const frame = { x: 0, y: 0, w: 20, h: 30 };
  const middle = { zoom: 1, x: 0.5, y: 0.5 };
  // Twice as wide as high, so the height decides.
  expect(photoPlace(middle, { width: 200, height: 100 }, frame)).toEqual({ x: -20, y: 0, w: 60, h: 30 });
  expect(photoPlace({ ...middle, x: 0 }, { width: 200, height: 100 }, frame).x).toBeCloseTo(0);
  expect(photoPlace({ ...middle, x: 1 }, { width: 200, height: 100 }, frame).x).toBe(-40);
  expect(photoPlace({ ...middle, zoom: 2 }, { width: 20, height: 30 }, frame)).toEqual({
    x: -10,
    y: -15,
    w: 40,
    h: 60,
  });
});

test('paper is whole millimeters, with the card in its middle', () => {
  expect(paperOf(NEW_CARD, { isTurned: false, x: 0, y: 0 })).toEqual({
    width: 86,
    height: 54,
    transform: 'translate(0 0) translate(-1.8 -2)',
  });
  expect(paperOf(NEW_CARD, { isTurned: true, x: 0.4, y: -1 })).toEqual({
    width: 54,
    height: 86,
    transform: 'translate(0.4 -1) translate(54 0) rotate(90) translate(-1.8 -2)',
  });
});

test.each([
  // From the front the machine counts from the right, so the left edge is at across + width.
  ['left', (o: DesignObject) => o.across + o.width],
  ['center', (o: DesignObject) => o.across + o.width / 2],
  ['right', (o: DesignObject) => o.across],
] as const)('other words keep the %s edge and the line they stand on', (align, edge) => {
  // Letters stand on 0: these hang 2 mm below it.
  const before = { ...object(30, 10, 20, 10), box: { x: 0, y: -8, w: 20, h: 10 } };
  const after = { ...before, width: 32, height: 12, box: { x: 0, y: -8, w: 32, h: 12 } };
  const next = onSameLine(before, after, false, align);
  expect(edge(next)).toBeCloseTo(edge(before));
  expect(next.along).toBeCloseTo(8);
});
