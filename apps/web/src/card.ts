import { type Box, extent, footprint, type SnapLines, shapePaths, tidy } from '@jinka/core';
import { hasFields } from './table';
import type { DesignObject, Photo } from './useDesign';

/** The size as it is shown, so a card that stands upright is higher than wide. All lengths are in mm. */
export interface Card {
  width: number;
  height: number;
  radius: number;
  hasBack: boolean;
}
/** How far color goes on past the edge of a card. */
export const CARD_BLEED_MM = 2;
/** Nothing important should be closer to the edge. */
export const CARD_SAFE_MM = 3;
export const NEW_CARD: Card = { width: 85.6, height: 54, radius: 3, hasBack: false };

/** What objects are placed on: the card with its bleed. Counted from its right front corner, like material. */
export const pageOf = ({ width, height }: Card) => ({
  w: tidy(width + 2 * CARD_BLEED_MM),
  h: tidy(height + 2 * CARD_BLEED_MM),
});
/** The part of the page that is safe from the edges of the card. */
export function safeOf({ width, height }: Card): Box {
  const edge = CARD_BLEED_MM + CARD_SAFE_MM;
  return { x: edge, y: edge, w: tidy(width - 2 * CARD_SAFE_MM), h: tidy(height - 2 * CARD_SAFE_MM) };
}

export function cardSnapLines(card: Card): { x: SnapLines; y: SnapLines } {
  const { w, h } = pageOf(card);
  const lines = (end: number): SnapLines => ({
    end,
    center: end / 2,
    more: [CARD_BLEED_MM, CARD_BLEED_MM + CARD_SAFE_MM].flatMap((mm) => [mm, tidy(end - mm)]),
  });
  return { x: lines(w), y: lines(h) };
}

/** Makes a frame or a shape as large as the page, so no white edge is left when the print is a little off. */
export function cover(object: DesignObject, card: Card): DesignObject {
  const { w, h } = pageOf(card);
  const shape = { kind: 'box', radius: 0, isLocked: false } as const;
  const size = { width: w, height: h, box: { x: 0, y: 0, w, h }, paths: shapePaths(shape, w, h) };
  return { ...object, ...size, shape, rotate: 0, across: 0, along: 0 };
}

/** For another size of the card. The middle stays the middle, and what covered the card still does. */
export function resizeCard(objects: DesignObject[], from: Card, to: Card): DesignObject[] {
  const [before, after] = [pageOf(from), pageOf(to)];
  const covers = (o: DesignObject) => {
    const { x, y, w, h } = footprint(o);
    return (
      o.shape?.kind === 'box' &&
      Math.max(Math.abs(x), Math.abs(y), Math.abs(w - before.w), Math.abs(h - before.h)) < 0.05
    );
  };
  /** A field can be longer than what comes in its place, so its own edge says nothing. */
  const place = ({ text }: DesignObject, mm: number) =>
    tidy(text && hasFields(text.spec.text) ? mm : Math.max(0, mm));
  return objects.map((o) =>
    covers(o)
      ? cover(o, to)
      : {
          ...o,
          across: place(o, o.across + (after.w - before.w) / 2),
          along: place(o, o.along + (after.h - before.h) / 2),
        },
  );
}

/** A copy that is seen to be one: a little to the right and lower, or to the other side where that would not fit. */
export function besideOnCard(objects: DesignObject[]): { across: number; along: number } {
  const { x, y } = extent(objects);
  const place = (mm: number) => (mm >= CARD_SAFE_MM ? mm - CARD_SAFE_MM : mm + CARD_SAFE_MM);
  return { across: place(x), along: place(y) };
}

/** Where the whole picture lies, so that it fills its frame. `x` and `y` tell which part is seen when it is larger. */
export function photoPlace(
  { zoom, x, y }: Omit<Photo, 'data'>,
  picture: { width: number; height: number },
  frame: Box,
): Box {
  const scale = Math.max(frame.w / picture.width, frame.h / picture.height) * zoom;
  const [w, h] = [picture.width * scale, picture.height * scale];
  return { x: frame.x - (w - frame.w) * x, y: frame.y - (h - frame.h) * y, w, h };
}

/** How a card lies on the paper of the printer. `x` and `y` move the print to the right and down. */
export interface PaperPlace {
  isTurned: boolean;
  x: number;
  y: number;
}
/**
 * The paper for one card, and how its page is moved there. Whole millimeters, because that is how printers name the
 * size of a card: 54 x 86. The bleed fills the difference.
 */
export function paperOf(card: Card, { isTurned, x, y }: PaperPlace) {
  const page = pageOf(card);
  const [width, height] = [Math.ceil(card.width), Math.ceil(card.height)];
  const middle = `translate(${tidy((width - page.w) / 2)} ${tidy((height - page.h) / 2)})`;
  return isTurned
    ? {
        width: height,
        height: width,
        transform: `translate(${x} ${y}) translate(${height} 0) rotate(90) ${middle}`,
      }
    : { width, height, transform: `translate(${x} ${y}) ${middle}` };
}
