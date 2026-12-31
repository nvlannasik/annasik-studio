import { copyPlaces, MARK_MARGIN_MM, type Point, pack, shapePaths, tidy } from '@jinka/core';
import { CARD_BLEED_MM, type Card } from './card';
import { asKind, LOOSE_MM, type Settings } from './settings';
import type { DesignObject } from './useDesign';

/** One side of one card. */
export interface Sticker {
  /** In the table, counted from 0. */
  row: number;
  isBack: boolean;
}
/** Where the stickers of a full sheet lie, counted from the margin. All of them are turned alike. */
export interface SheetLayout {
  rotate: number;
  places: Point[];
}

/** A line is cut a little past its start, which must not reach the next sticker. */
const LEAST_GAP_MM = 2;

/** The settings of a sheet of stickers: always A4 that is printed first, whatever the design is cut from. */
export function forStickers(s: Settings): Settings {
  const bleed = Math.min(s.bleed, CARD_BLEED_MM);
  return {
    ...asKind(s, 'print'),
    materialWidth: 210,
    materialLength: 297,
    isSheet: true,
    bleed,
    // The color that goes past a sticker must stay off the marks and off the next one.
    margin: MARK_MARGIN_MM + Math.max(0, bleed - 1),
    gap: Math.max(LEAST_GAP_MM, 2 * bleed),
    weedBox: false,
    printCut: true,
    printMarks: false,
    hasMarks: false,
  };
}

/** A little smaller than the card, so it never sticks out at the edge. */
export const outlineOf = ({ width, height, radius }: Card, inset: number) => ({
  width: tidy(width - 2 * inset),
  height: tidy(height - 2 * inset),
  radius: Math.max(0, tidy(radius - inset)),
});

/** As many as fit, upright or turned. null when not even one does. */
export function placesOnSheet(card: Card, s: Settings): SheetLayout | null {
  const { width, height } = outlineOf(card, s.stickerInset);
  const room = s.materialWidth - 2 * s.margin;
  const found = pack([{ width, height, rotate: 0, across: 0, along: 0 }], {
    copies: 1,
    gap: s.gap,
    width: room,
    fillLength: s.materialLength - LOOSE_MM - s.margin - s.bleed,
  });
  if (!found) return null;
  const { items, copies } = found;
  return { rotate: items[0]!.rotate, places: copyPlaces(items, { copies, gap: s.gap, margin: 0 }, room) };
}

/** What is cut: only the edges. What is printed on them comes later. */
export function stickerObjects(card: Card, s: Settings, { rotate, places }: SheetLayout): DesignObject[] {
  const { width, height, radius } = outlineOf(card, s.stickerInset);
  const paths = shapePaths({ kind: 'box', radius }, width, height);
  const box = { x: 0, y: 0, w: width, h: height };
  return places.map(([across, along], i) => ({
    // Never the id of something on the card, which is printed on the same sheet.
    ...{ id: -1 - i, file: '', notes: [], paths, box, width, height, rotate },
    across: tidy(across),
    along: tidy(along),
  }));
}

export const inSheets = (stickers: Sticker[], perSheet: number): Sticker[][] =>
  Array.from({ length: Math.ceil(stickers.length / perSheet) }, (_, i) =>
    stickers.slice(i * perSheet, (i + 1) * perSheet),
  );
