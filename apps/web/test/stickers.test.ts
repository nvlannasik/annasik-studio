import { buildJob, footprint, MARK_ARM_MM, overlaps } from '@jinka/core';
import { expect, test } from 'vitest';
import { type Card, NEW_CARD } from '../src/card';
import { marksOn } from '../src/marks';
import { changeAs, DEFAULT_SETTINGS, isPrintCut, LOOSE_MM, toJobOptions } from '../src/settings';
import { forStickers, inSheets, outlineOf, placesOnSheet, stickerObjects } from '../src/stickers';

const upright: Card = { ...NEW_CARD, width: 54, height: 85.6 };
const settingsFor = (stickerInset: number, bleed: number) =>
  forStickers({ ...DEFAULT_SETTINGS, stickerInset, bleed });

test('a sticker is smaller than its card, and its corners shrink along', () => {
  expect(outlineOf(NEW_CARD, 0.5)).toEqual({ width: 84.6, height: 53, radius: 2.5 });
  expect(outlineOf({ ...NEW_CARD, radius: 1 }, 2)).toEqual({ width: 81.6, height: 50, radius: 0 });
});

test('stickers never touch a mark, each other, or the end of the sheet', () => {
  const small: Card = { ...NEW_CARD, width: 20, height: 25 };
  for (const card of [NEW_CARD, upright, small, { ...NEW_CARD, width: 180, height: 250 }])
    for (const inset of [0, 0.5, 2])
      for (const bleed of [0, 1, 2]) {
        const s = settingsFor(inset, bleed);
        const layout = placesOnSheet(card, s)!;
        const boxes = stickerObjects(card, s, layout).map((o) => {
          const { x, y, w, h } = footprint(o);
          // With the color that goes past the cut line.
          return {
            x: x + s.margin - bleed,
            y: y + s.margin - bleed,
            w: w + 2 * bleed - 1e-6,
            h: h + 2 * bleed - 1e-6,
          };
        });
        const marks = marksOn(s).map(([x, y]) => ({
          x: x - MARK_ARM_MM,
          y: y - MARK_ARM_MM,
          w: 2 * MARK_ARM_MM,
          h: 2 * MARK_ARM_MM,
        }));
        expect(boxes.length).toBeGreaterThan(0);
        boxes.forEach((box, i) => {
          expect(Math.min(box.x, box.y)).toBeGreaterThan(0);
          expect(box.x + box.w).toBeLessThan(210);
          expect(box.y + box.h).toBeLessThanOrEqual(297 - LOOSE_MM);
          expect([...marks, ...boxes.slice(i + 1)].some((other) => overlaps(box, other))).toBe(false);
        });
      }
});

test('a sheet of A4 holds nine cards, and none that is larger than itself', () => {
  expect(placesOnSheet(NEW_CARD, settingsFor(0.5, 1))).toMatchObject({ rotate: 90 });
  expect(placesOnSheet(NEW_CARD, settingsFor(0.5, 1))!.places).toHaveLength(9);
  expect(placesOnSheet(upright, settingsFor(0.5, 1))!.places).toHaveLength(9);
  expect(placesOnSheet({ ...NEW_CARD, width: 200, height: 290 }, settingsFor(0.5, 1))).toBeNull();
});

test('only the edges of the stickers are cut, and each of them once', () => {
  const s = settingsFor(0.5, 1);
  const objects = stickerObjects(NEW_CARD, s, placesOnSheet(NEW_CARD, s)!);
  const job = buildJob(objects, toJobOptions(s, { mirror: false, copies: 1 }, [0, 0]));
  expect(job.problem).toBeUndefined();
  expect(job.paths).toHaveLength(9);
  expect(job.shapeCount).toBe(9);
});

test('what does not fit on one sheet goes on to the next', () => {
  const all = Array.from({ length: 20 }, (_, row) => ({ row, isBack: false }));
  const sheets = inSheets(all, 9);
  expect(sheets.map((sheet) => sheet.length)).toEqual([9, 9, 2]);
  expect(sheets.flat()).toEqual(all);
  expect(inSheets([], 9)).toEqual([]);
});

test('the sheet is always a printed A4, and keeps its hands off the settings of another material', () => {
  const vinyl = { ...DEFAULT_SETTINGS, panelForce: 87, twice: true, printMarks: true, hasMarks: true };
  const s = forStickers(vinyl);
  expect(s).toMatchObject({
    kind: 'print',
    panelForce: 0,
    twice: false,
    materialWidth: 210,
    hasMarks: false,
  });
  expect(isPrintCut(s)).toBe(true);
  const changed = changeAs(vinyl, 'print', { panelForce: 55, jogStep: 1 });
  expect(changed).toMatchObject({ kind: 'vinyl', panelForce: 87, twice: true, jogStep: 1 });
  expect(forStickers(changed)).toMatchObject({ panelForce: 55, twice: false, jogStep: 1 });
  expect(changeAs({ ...vinyl, kind: 'print' }, 'print', { panelForce: 55 }).panelForce).toBe(55);
});
