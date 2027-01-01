import {
  alignItems,
  type Box,
  bounds,
  type Corner,
  cornerOf,
  extent,
  findSpot,
  flowPlaces,
  footprint,
  frameAround,
  type JoinedColor,
  type LayoutItem,
  mirrorItems,
  opposite,
  type PackOptions,
  type Path,
  type Point,
  pack,
  placePaths,
  rotateItems,
  type ShapeSpec,
  shapePaths,
  silhouette,
  stackOf,
  type TraceMode,
  type TraceOptions,
  tidy,
  turnItems,
  unitsOf,
} from '@jinka/core';
import type { TextOptions } from '@jinka/text';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { besideOnCard, type Card, cover, NEW_CARD, pageOf, resizeCard } from './card';
import { type Filled, fill, problemsOf, unfill } from './fill';
import { BUILT_IN_FONTS, type FontChoice } from './fonts';
import { amend, commit, type History, redo, start, undo } from './history';
import { t } from './i18n';
import { isPicture, loadPhoto, outlineImage, readImage } from './pictures';
import { qrFrame } from './qr';
import { type Art, loadArt } from './svgPicture';
import { type CardData, type CardRow, columnsOf, NO_DATA, renameField } from './table';
import {
  loadLetters,
  NEW_TEXT,
  onSameLine,
  outline,
  outlineNow,
  reworded,
  round1,
  sizeOf,
} from './textLines';
import {
  closedLines,
  type Drawing,
  isMulticolor,
  placeOf,
  readDrawing,
  specOf,
  type TracedText,
} from './traced';

export interface TextSpec extends TextOptions {
  fontId: string;
  cut: 'text' | 'both' | 'outline';
  /** From the letters to the line around them, before the text is scaled. So it grows with the text. */
  outline: number;
}
/** A drawn shape. Its corners keep their radius when it is resized. */
export interface Shape extends ShapeSpec {
  /** Whether width and height change together. */
  isLocked: boolean;
}
/** `scale` and all lengths are in real mm, so the outline keeps its distance when the object is resized. */
export interface ImageSpec extends TraceOptions {
  /** The image file as it was opened. */
  data: Uint8Array;
  mode: TraceMode;
  sensitivity: number;
}
/** Lengths are in mm at the size of the file, so the distance grows with the object. */
export interface SvgSpec {
  art: Art;
  /** Every line in the file. */
  lines: Path[];
  cut: 'all' | 'outline';
  /** From the drawing to the line around it. */
  distance: number;
  /** Printed as it is in the file. */
  isColored: boolean;
}
export interface Outlines {
  paths: Path[];
  /** Of a text with a line around it, because `paths` may then be only that line. */
  letters?: Path[];
  notes: string[];
}
/** A picture that fills the shape of its object. Unlike an image it is never traced, so it can be any photo. */
export interface Photo {
  /** The image file as it was opened. */
  data: Uint8Array;
  /** 1 just fills the shape. Up to 5. */
  zoom: number;
  /** Which part is seen, from 0 to 1. */
  x: number;
  y: number;
}
/** The card that is printed on a sticker. All in the units of the sticker. */
export interface Face {
  /** Filled in, as they lie on the card. */
  objects: DesignObject[];
  /** The same, for the screen. */
  canvas: HTMLCanvasElement;
  /** Where the page of the card lies. */
  page: Box;
  /** How far it is printed. */
  clip: Path[];
}
/** An SVG file, an image, a text or a shape. Without paths (an empty text) it is not cut. */
export interface DesignObject extends LayoutItem, Outlines {
  id: number;
  /** File name of an SVG or an image. */
  file: string;
  box: Box;
  /** The letter size stays the same while the text is edited, so width and height follow from the scale. */
  text?: {
    spec: TextSpec;
    scale: number;
    /** On a card, for words that differ from card to card, in mm. Without it, up to the safe line. */
    maxWidth?: number;
  };
  image?: ImageSpec;
  shape?: Shape;
  /** Always with a shape. */
  photo?: Photo;
  /** On a card, in place of any picture of its own: the photo of the row in the table. Always with a shape. */
  fromData?: boolean | undefined;
  /** A QR code on a card. What it says can have fields, like a text. */
  qr?: { text: string };
  /** Only of what is seen of one card, never in the layout. */
  filled?: Filled;
  /** Only of a sticker on a sheet, never in a design. */
  face?: Face;
  /** Not in SVG objects from before their colors could be printed. */
  svg?: SvgSpec;
  /** What its SVG is made of, when it was traced from a photo. */
  drawing?: Drawing;
  /** Printed inside the cut lines, as #rrggbb. Not for images, which have their own colors. */
  fill?: string | undefined;
  /** Printed between the letters or the colors of an SVG and the line around them. */
  backing?: string | undefined;
  /** Colors of an image or an SVG that are shown and printed as others. The file itself stays as it was. */
  recolored?: JoinedColor[] | undefined;
  /** On the back of the shirt. Changes nothing about the cut. */
  onBack?: boolean | undefined;
  /** On the back of a card. */
  cardBack?: boolean | undefined;
}

/** How the design is split into one cut per color, for material that has only one. Colors are #rrggbb. */
export interface LayerSpec {
  isOn: boolean;
  /** How many colors. 0 finds out by itself. */
  count: number;
  /** How far a color goes on below the next one, in mm. */
  overlap: number;
  /** The same rectangle around every layer, to line them up. */
  hasFrame: boolean;
  /** From the lowest to the uppermost. Empty is light before dark. */
  order: string[];
  /** Not cut, such as the color of the shirt. */
  skipped: string[];
  /** Cut together with another color, from the same material. */
  joined: JoinedColor[];
}
export const NO_LAYERS: LayerSpec = {
  isOn: false,
  count: 0,
  overlap: 1,
  hasFrame: false,
  order: [],
  skipped: [],
  joined: [],
};

/** Where a photo shows the shirt. All are parts of its width or height, from 0 to 1. */
export interface ShirtPhoto {
  /** The image file, made smaller. */
  data: Uint8Array;
  /** The sides of the shirt just below the sleeves. */
  left: number;
  right: number;
  /** The lowest point of the collar. */
  collar: number;
}
/** Where the design goes on one side of the shirt, seen from that side. Lengths are in mm. */
export interface ShirtPlace {
  /** From the middle of the shirt to that of the design. To the right is more. */
  x: number;
  /** From the collar to the design. */
  y: number;
  /** Absent for the shirt that comes with the app. */
  photo?: ShirtPhoto | undefined;
}
/** One side of the shirt, as it will look. */
export interface ShirtSide extends ShirtPlace {
  /** Of the shirt, as #rrggbb. A photo of one's own keeps its color. */
  color: string;
  /** From side to side, just below the sleeves, in mm. */
  chest: number;
}
/** The front, and what is different on the back. */
export interface MockupSpec extends ShirtSide {
  back: ShirtPlace;
}
const FIRST_PLACE = { x: 0, y: 80 };
export const NO_MOCKUP: MockupSpec = {
  color: '#1b1b1e',
  chest: 560,
  ...FIRST_PLACE,
  back: FIRST_PLACE,
};
export const sideOf = ({ back, ...front }: MockupSpec, isBack: boolean): ShirtSide =>
  isBack ? { ...front, photo: undefined, ...back } : front;

/** What undo and redo go back and forth through. */
export interface Content {
  objects: DesignObject[];
  mirror: boolean;
  copies: number;
  /** Finished items in the design, for the cost. More than one when it has the names of several people. */
  pieces: number;
  layers: LayerSpec;
  mockup: MockupSpec;
  /** null for a design that is cut. */
  card: Card | null;
  /** What differs from card to card. */
  data: CardData;
}

const EMPTY: Content = {
  objects: [],
  mirror: false,
  copies: 1,
  pieces: 1,
  layers: NO_LAYERS,
  mockup: NO_MOCKUP,
  card: null,
  data: NO_DATA,
};

/** What the other kind of work starts with. */
const EMPTY_CARD: Content = { ...EMPTY, card: NEW_CARD };
const emptyLike = ({ card }: Content) => (card ? EMPTY_CARD : EMPTY);

/** The design that is cut and the card each have steps of their own, so opening one never loses the other. */
interface Works {
  history: History<Content>;
  away: History<Content>;
}
/** Brings one of them to the front. */
const bring = (works: Works, isCard: boolean): Works =>
  (works.history.present.card !== null) === isCard ? works : { history: works.away, away: works.history };

/** From the size an object was made at to its real size. */
export const scaleOf = ({ box, width, height }: DesignObject) =>
  box.w > box.h ? width / box.w : height / box.h;

/** What is cut of an SVG, at the scale that it has. */
function recut(o: DesignObject, svg: SvgSpec) {
  const lines = o.drawing ? closedLines(o.drawing) : svg.lines;
  const outline = svg.cut === 'outline' ? silhouette(lines, svg.distance) : [];
  // Only loose lines and no distance: there is no edge to cut.
  const paths = outline.length ? outline : svg.lines;
  const box = bounds(paths);
  return { svg, paths, box, ...sizeOf(box, scaleOf(o)) };
}

/** Around a sticker that was traced. */
const STICKER_EDGE_MM = 2;
/** A text in place of letters that were traced, before it is known where the drawing lies. */
type Lettering = Pick<DesignObject, 'text' | 'paths' | 'letters' | 'notes' | 'box' | 'fill' | 'printOnly'> & {
  id: number;
  /** On the drawing. */
  at: Point;
};
/** How the shapes of the same drawing are used. */
interface Usage {
  isColored: boolean;
  isSticker: boolean;
  isPrintOnly: boolean;
}
async function letter(
  text: TracedText,
  shapes: Drawing['shapes'],
  { isColored, isSticker, isPrintOnly }: Usage,
  fonts: FontChoice[],
  id: number,
): Promise<Lettering> {
  const match = text.matches[text.chosen]!;
  const plain = specOf(text.words, match);
  const { scale, at } = placeOf(match, text.moved);
  const font = fonts.find((f) => f.id === plain.fontId)!;
  const letters = await outline(plain, font);
  const { x, y, w, h } = bounds(letters.paths);
  const corners: Point[] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  const area = corners.map(([x, y]): Point => [at[0] + x * scale, at[1] + y * scale]);
  const around = {
    color: '',
    curves: [area.map((at) => ({ at, before: at, after: at, isSmooth: false }))],
  };
  // On a sticker the words lie on something that is cut out. Words that stand alone are cut out themselves.
  const isOnShape = stackOf([...shapes, around]).at(-1)!.below >= 0;
  const isAlone = isSticker && !isOnShape && !isPrintOnly;
  const spec: TextSpec = isAlone ? { ...plain, cut: 'outline', outline: STICKER_EDGE_MM / scale } : plain;
  const outlines = isAlone ? await outline(spec, font) : letters;
  return {
    ...outlines,
    id,
    at,
    box: bounds(outlines.paths),
    text: { spec, scale },
    fill: isColored ? text.color : undefined,
    ...((isPrintOnly || (isSticker && isOnShape)) && { printOnly: true }),
  };
}

/** Puts the texts where their letters were, and together with the shapes, if any are left. */
function withTexts(
  base: DesignObject,
  texts: Lettering[],
  hasShapes: boolean,
  mirror: boolean,
  newId: () => number,
): DesignObject[] {
  const where = (o: DesignObject, at: Point) =>
    placePaths(o, [{ closed: false, pts: [at] }], mirror)[0]!.pts[0]!;
  const { rotate, onBack, cardBack } = base;
  const placed = texts.map(({ at, ...lettering }): DesignObject => {
    const scale = lettering.text!.scale * scaleOf(base);
    const o: DesignObject = {
      ...lettering,
      file: '',
      text: { ...lettering.text!, scale },
      ...sizeOf(lettering.box, scale),
      rotate,
      across: 0,
      along: 0,
      ...(onBack && { onBack }),
      ...(cardBack && { cardBack }),
    };
    const [[x, y], [fromX, fromY]] = [where(base, at), where(o, [0, 0])];
    return { ...o, across: tidy(x - fromX), along: tidy(y - fromY) };
  });
  const all = hasShapes ? [base, ...placed] : placed;
  const group = base.group ?? (all.length > 1 ? newId() : undefined);
  return group === undefined ? all : all.map((o) => ({ ...o, group }));
}
/** Moves all of them together until nothing lies before the start of the material. */
function inside(objects: DesignObject[]): DesignObject[] {
  const { x, y } = extent(objects);
  const [dx, dy] = [Math.max(0, -x), Math.max(0, -y)];
  if (!dx && !dy) return objects;
  return objects.map((o) => ({ ...o, across: tidy(o.across + dx), along: tidy(o.along + dy) }));
}

const drawn = (shape: Shape, width: number, height: number) => ({
  shape,
  width,
  height,
  box: { x: 0, y: 0, w: width, h: height },
  paths: shapePaths(shape, width, height),
});

/** One measure is given, the other follows. */
function resized(
  { box, text, image, shape, ...o }: DesignObject,
  side: 'width' | 'height',
  mm: number,
): Partial<DesignObject> {
  if (shape) {
    const other = side === 'width' ? 'height' : 'width';
    const size = { [side]: mm, [other]: round1((o[other] * mm) / o[side]) } as Record<typeof side, number>;
    return drawn(shape, size.width, size.height);
  }
  const { w, h } = box;
  if (text) {
    const scale = mm / (side === 'width' ? w : h);
    return { ...sizeOf(box, scale), text: { ...text, scale } };
  }
  if (image) {
    // Only the image grows, not the distance to the cut line. The lines themselves follow a moment later.
    const around = 2 * image.distance;
    const k = Math.max(0.01, (mm - around) / ((side === 'width' ? w : h) - around));
    const grown = (from: number, size: number) => [
      (from + image.distance) * k - image.distance,
      (size - around) * k + around,
    ];
    const [[x, newW], [y, newH]] = [grown(box.x, w), grown(box.y, h)] as [[number, number], [number, number]];
    const larger = { x, y, w: newW, h: newH };
    return { box: larger, ...sizeOf(larger), image: { ...image, scale: image.scale * k } };
  }
  if (w <= 0 || h <= 0) return { [side]: mm };
  return side === 'width'
    ? { width: mm, height: round1((mm * h) / w) }
    : { height: mm, width: round1((mm * w) / h) };
}

export const nameOf = (o: DesignObject) =>
  o.text || o.qr
    ? (o.text?.spec.text ?? o.qr!.text).trim().split('\n')[0] || (o.qr ? 'QR' : t('Teks kosong'))
    : o.fromData
      ? t('Foto dari data')
      : o.shape && !o.photo
        ? o.shape.kind === 'box'
          ? t('Kotak')
          : o.width === o.height
            ? t('Lingkaran')
            : t('Oval')
        : o.file;

/** The ids of what moves together with this object: its group, or only itself. */
export const unitOf = (objects: DesignObject[], object: DesignObject) =>
  unitsOf(objects)
    .find((unit) => unit.includes(object))!
    .map((o) => o.id);

/** Objects from another place, such as a file or a copy, must not end up in a group that is already there. */
function regroup(objects: DesignObject[], newId: () => number): DesignObject[] {
  const groups = new Map(
    unitsOf(objects).map(([first, second]) => [first!.group, second ? newId() : undefined]),
  );
  return objects.map(({ group, ...o }) => {
    const next = group === undefined ? undefined : groups.get(group);
    return { ...o, id: newId(), ...(next !== undefined && { group: next }) };
  });
}

/** What texts and codes say, with their fields. */
export const templatesOf = (objects: DesignObject[]) =>
  objects.flatMap((o) => o.text?.spec.text ?? o.qr?.text ?? []);
/** What is seen of a card is filled in. This is what is kept of it. */
const layoutIn =
  ({ card }: Content) =>
  (o: DesignObject) =>
    card ? unfill(o, card) : o;

const CARD_TEXT_MM = 5;
const CARD_QR_MM = 18;
/** In the middle of the card, not too large, and with a color, because a card is only printed. */
function putOnCard(o: DesignObject, card: Card): DesignObject {
  const page = pageOf(card);
  const wanted = o.text ? CARD_TEXT_MM : o.qr && CARD_QR_MM;
  const k = wanted ? wanted / o.height : Math.min(1, card.height / 2 / o.height, card.width / 2 / o.width);
  const isPlain = o.shape && !o.photo && !o.fromData;
  const fill = o.text || o.qr ? '#000000' : isPlain ? '#2f6fde' : undefined;
  const next = {
    ...o,
    ...resized(o, 'height', round1(o.height * k)),
    printOnly: true,
    ...(fill && { fill }),
    ...(o.qr && { backing: '#ffffff' }),
  };
  return {
    ...next,
    across: Math.max(0, tidy((page.w - next.width) / 2)),
    along: Math.max(0, tidy((page.h - next.height) / 2)),
  };
}

/** Everything that is cut together. */
export function useDesign(
  onError: (e: unknown) => void,
  /** Which side is on the screen, of the shirt or of a card. */
  isBack: boolean,
  /** New objects go on that side of the shirt. */
  isShirt: boolean,
) {
  const [works, setWorks] = useState<Works>(() => ({ history: start(EMPTY), away: start(EMPTY_CARD) }));
  const { history, away } = works;
  const setHistory = useCallback(
    (update: (h: History<Content>) => History<Content>) =>
      setWorks((w) => ({ ...w, history: update(w.history) })),
    [],
  );
  /** For results that arrive late: meanwhile the other one can be on the screen. */
  const amendAll = useCallback(
    (update: (c: Content) => Content) =>
      setWorks((w) => ({ history: amend(w.history, update), away: amend(w.away, update) })),
    [],
  );
  const { present } = history;
  const { objects: all, mirror, copies, pieces, layers, mockup, card, data } = present;
  const isCard = card !== null;
  const isCardBack = !!card?.hasBack && isBack;
  const [fonts, setFonts] = useState(BUILT_IN_FONTS);
  const [chosenRow, setRow] = useState(0);
  const row = Math.min(chosenRow, Math.max(0, data.rows.length - 1));
  /** A card as it is seen: the layout with the words and the photo of a row. */
  const seeIn = useCallback(
    (c: Content, at = row) => {
      if (!c.card) return (o: DesignObject) => o;
      const filling = {
        data: c.data,
        row: at,
        card: c.card,
        lines: (spec: TextSpec, words: string) =>
          outlineNow(spec, words, fonts.find((f) => f.id === spec.fontId)!),
      };
      return (o: DesignObject) => fill(o, filling);
    },
    [row, fonts],
  );
  const [photosSeen, setPhotosSeen] = useState(0);
  /** The other side of a card is left out: nothing there is seen, chosen or changed. */
  // biome-ignore lint/correctness/useExhaustiveDependencies: a photo that was loaded has to be drawn.
  const objects = useMemo(
    () =>
      present.card
        ? present.objects.filter((o) => (o.cardBack === true) === isCardBack).map(seeIn(present))
        : present.objects,
    [present, isCardBack, seeIn, photosSeen],
  );
  const [selection, setSelection] = useState({ ids: [] as number[], isNew: false });
  const lastId = useRef(0);
  const outlined = useRef(new WeakSet<TextSpec | ImageSpec | Art | Uint8Array>());
  const report = useRef(onError);
  report.current = onError;

  /** Steps with the same key that follow each other quickly are undone together. */
  const step = useCallback(
    (update: (c: Content) => Content, key?: string) => {
      const now = Date.now();
      setHistory((h) => commit(h, update(h.present), key, now));
    },
    [setHistory],
  );
  const replace = useCallback(
    (changed: DesignObject[], key: string) => {
      step((c) => {
        const byId = new Map(changed.map(layoutIn(c)).map((o) => [o.id, o]));
        return { ...c, objects: c.objects.map((o) => byId.get(o.id) ?? o) };
      }, key);
    },
    [step],
  );
  const change = (id: number, what: string, update: (o: DesignObject) => Partial<DesignObject>) =>
    step(
      (c) => ({ ...c, objects: c.objects.map((o) => (o.id === id ? { ...o, ...update(o) } : o)) }),
      `${what} ${id}`,
    );

  /** For what is measured on the screen, such as a size or a turn. */
  const changeSeen: typeof change = (id, what, update) =>
    step((c) => {
      const next = (o: DesignObject) => {
        const seen = seeIn(c)(o);
        return layoutIn(c)({ ...seen, ...update(seen) });
      };
      return { ...c, objects: c.objects.map((o) => (o.id === id ? next(o) : o)) };
    }, `${what} ${id}`);

  const rowPhoto = data.rows[row]?.photo?.data;
  useEffect(() => {
    if (rowPhoto)
      loadPhoto(rowPhoto, true).then(
        () => setPhotosSeen((n) => n + 1),
        (e) => report.current(e),
      );
  }, [rowPhoto]);

  // Redraws a text or an image after its spec changed, in every step that has this spec. Otherwise undo could bring
  // back a text with the outlines of another one.
  useEffect(() => {
    const show = () => amendAll((c) => ({ ...c, objects: [...c.objects] }));
    for (const { text, image, svg, photo } of all) {
      if (photo && !outlined.current.has(photo.data)) {
        outlined.current.add(photo.data);
        loadPhoto(photo.data).then(show, (e) => report.current(e));
      }
      if (svg && !outlined.current.has(svg.art)) {
        outlined.current.add(svg.art);
        loadArt(svg.art).then(show, (e) => report.current(e));
      }
      const spec = text?.spec ?? image;
      if (!spec || outlined.current.has(spec)) continue;
      outlined.current.add(spec);
      const outlining =
        'data' in spec ? outlineImage(spec) : outline(spec, fonts.find((f) => f.id === spec.fontId)!);
      outlining.then(
        (outlines) => {
          const redrawn = (o: DesignObject, isOnCard: boolean): DesignObject => {
            if ((o.text?.spec ?? o.image) !== spec) return o;
            if (!outlines.paths.length) return { ...o, ...outlines };
            const box = bounds(outlines.paths);
            const next = { ...o, ...outlines, box, ...sizeOf(box, o.text?.scale) };
            if (!isOnCard || !o.text) return next;
            const { across, along } = onSameLine(o, next, false, o.text.spec.align);
            // Not kept above zero: a name can be shorter than the field that stands for it.
            return { ...next, across: tidy(across), along: tidy(along) };
          };
          amendAll((c) => ({ ...c, objects: c.objects.map((o) => redrawn(o, c.card !== null)) }));
        },
        (e) => report.current(e),
      );
    }
  }, [all, fonts, amendAll]);

  function add(
    outlines: Outlines,
    content: Pick<
      DesignObject,
      'file' | 'text' | 'image' | 'shape' | 'svg' | 'drawing' | 'photo' | 'fromData' | 'qr'
    >,
    gap: number,
    availableWidth: number,
    /** What comes with it, or in its place. */
    texts: Lettering[] = [],
    hasShapes = true,
  ) {
    const id = ++lastId.current;
    const box = bounds(outlines.paths);
    const size = { ...sizeOf(box), rotate: 0 as const };
    step((c) => {
      const spot = findSpot(c.objects, size, gap, availableWidth);
      const added = { ...outlines, ...content, ...size, ...spot, id, box };
      if (c.card) {
        const placed = { ...putOnCard(added, c.card), ...(isCardBack && { cardBack: true }) };
        return { ...c, objects: [...c.objects, ...withTexts(placed, texts, hasShapes, c.mirror, newId)] };
      }
      const placed = { ...added, ...(isShirt && isBack && { onBack: true }) };
      return {
        ...c,
        objects: [...c.objects, ...inside(withTexts(placed, texts, hasShapes, c.mirror, newId))],
      };
    });
    setSelection({ ids: [...(hasShapes ? [id] : []), ...texts.map((o) => o.id)], isNew: true });
  }

  const newId = () => ++lastId.current;
  const letterAll = async (texts: TracedText[], { shapes }: Drawing, usage: Usage) => {
    const all = await Promise.all(texts.map((text) => letter(text, shapes, usage, fonts, newId())));
    // They have their lines already.
    for (const { text } of all) outlined.current.add(text!.spec);
    return all;
  };
  /** Ids are only unique within a session. */
  const withNewIds = (c: Content): Content => ({ ...c, objects: regroup(c.objects, newId) });
  const show = (isCard: boolean) => {
    setWorks((w) => bring(w, isCard));
    setSelection({ ids: [], isNew: false });
    setRow(0);
  };
  const shown = objects.filter((o) => !o.hidden);
  const chosenIn = (all: DesignObject[]) => all.filter((o) => selection.ids.includes(o.id));
  // What is hidden is only chosen by itself, because it must not move along with others.
  const chosen = chosenIn(shown).length ? chosenIn(shown) : chosenIn(objects);
  const last = shown.at(-1);
  // Never nothing, so the settings of an object are always at hand.
  if (!chosen.length && last) chosen.push(...shown.filter((o) => unitOf(shown, last).includes(o.id)));
  const chosenIds = chosen.map((o) => o.id);
  /** Changes the chosen objects together, in one step. */
  const changeChosen = (update: (chosen: DesignObject[]) => DesignObject[]) =>
    step((c) => {
      const before = c.objects.filter((o) => chosenIds.includes(o.id)).map(seeIn(c));
      const after = update(before);
      const isSame = (['across', 'along', 'rotate', 'group'] as const).every((name) =>
        after.every((o, i) => o[name] === before[i]![name]),
      );
      if (isSame) return c;
      const changed = new Map(after.map(layoutIn(c)).map((o) => [o.id, o]));
      return { ...c, objects: c.objects.map((o) => changed.get(o.id) ?? o) };
    });
  return {
    /** All of it, as it is saved. */
    content: present,
    /** On both sides of a card. */
    all,
    /** Of a card only those on the side that is on the screen. */
    objects,
    /** All that is not hidden. */
    shown,
    /** Everything that is chosen, in the order of the list. */
    chosen,
    /** Only when a single object is chosen. */
    selected: chosen.length === 1 ? chosen[0]! : null,
    /** Just added, so typing should work right away. */
    isNew: selection.isNew,
    fonts,
    mirror,
    copies,
    setCopies: (copies: number) => step((c) => ({ ...c, copies }), 'copies'),
    pieces,
    setPieces: (pieces: number) => step((c) => ({ ...c, pieces }), 'pieces'),
    layers,
    changeLayers: (to: Partial<LayerSpec>) =>
      step((c) => ({ ...c, layers: { ...c.layers, ...to } }), `layers ${Object.keys(to)}`),
    mockup,
    /** `key` tells one drag from the next. */
    /** Its color and width are those of both sides. */
    changeMockup: (to: Partial<ShirtSide>, isBack: boolean, key = `mockup ${Object.keys(to)}`) =>
      step(({ mockup, ...c }) => {
        const { color = mockup.color, chest = mockup.chest, ...place } = to;
        const front = isBack ? {} : place;
        const back = isBack ? { ...mockup.back, ...place } : mockup.back;
        return { ...c, mockup: { ...mockup, ...front, color, chest, back } };
      }, `${key} ${isBack}`),
    /** Moves the chosen objects to the other side of the shirt. */
    putOnBack: (onBack: boolean) =>
      step(
        (c) => ({
          ...c,
          objects: c.objects.map((o) =>
            chosenIds.includes(o.id) ? { ...o, onBack: onBack || undefined } : o,
          ),
        }),
        `side ${chosenIds}`,
      ),
    card,
    /** The one that is not on the screen, to be saved too. */
    away: away.present,
    /** Goes to the card, or back to the design that is cut. */
    showCard: show,
    newCard: () => {
      show(true);
      step(() => EMPTY_CARD);
    },
    changeCard: (to: Partial<Card>) =>
      step(
        (c) => {
          if (!c.card) return c;
          const card = { ...c.card, ...to };
          return { ...c, card, objects: resizeCard(c.objects, c.card, card) };
        },
        `card ${Object.keys(to)}`,
      ),
    data,
    /** Which card is on the screen, counted from 0. */
    row,
    setRow,
    /** Those of the table, and what the card asks for besides. */
    columns: columnsOf(data, templatesOf(all)),
    changeData: (update: (data: CardData) => CardData, key?: string) =>
      step((c) => {
        const next = update(c.data);
        return next === c.data ? c : { ...c, data: next };
      }, key),
    /** The card asks for it by its new name too. */
    renameColumn: (from: string, to: string) =>
      step((c) => ({
        ...c,
        data: { ...c.data, columns: c.data.columns.map((name) => (name === from ? to : name)) },
        objects: c.objects.map((o) => {
          const { text, qr } = o;
          if (qr) return { ...o, qr: { text: renameField(qr.text, from, to) } };
          const words = text && renameField(text.spec.text, from, to);
          if (!text || words === text.spec.text) return o;
          return { ...o, text: { ...text, spec: { ...text.spec, text: words! } } };
        }),
      })),
    /** Everything on both sides, as it is for this row. */
    checkCard: (at: number) => problemsOf(all.map(seeIn(present, at)), data, at),
    /** What is printed on one side, for each of the rows. */
    async cardsFor(rows: number[], isBack = isCardBack): Promise<DesignObject[][]> {
      const side = all.filter((o) => (o.cardBack === true) === isBack && !o.hidden);
      const used = new Set(side.map((o) => o.text?.spec.fontId));
      await Promise.all([
        ...fonts.filter((f) => used.has(f.id)).map(loadLetters),
        ...side.map((o) => (o.svg ? loadArt(o.svg.art) : o.photo && loadPhoto(o.photo.data))),
      ]);
      if (side.some((o) => o.fromData))
        // One after the other, because each is large while it is read.
        for (const { photo } of rows.flatMap((at) => data.rows[at] ?? []))
          if (photo) await loadPhoto(photo.data, true);
      return rows.map((at) => side.map(seeIn(present, at)));
    },
    /** Behind everything else. */
    coverCard: (id: number) =>
      step((c) => {
        const { card } = c;
        const object = c.objects.find((o) => o.id === id);
        if (!card || !object?.shape) return c;
        return { ...c, objects: [cover(object, card), ...c.objects.filter((o) => o !== object)] };
      }),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo: useCallback(() => setHistory(undo), [setHistory]),
    redo: useCallback(() => setHistory(redo), [setHistory]),
    /** The next design is likely to go on the same shirt. */
    clear: () => {
      show(false);
      step(({ mockup }) => ({
        ...EMPTY,
        mockup: { ...mockup, ...FIRST_PLACE, back: { ...mockup.back, ...FIRST_PLACE } },
      }));
    },

    addSvg: (file: string, outlines: Outlines, svg: SvgSpec, gap: number, availableWidth: number) =>
      add(outlines, { file, svg }, gap, availableWidth),
    /** In one color every line is cut. In more, it is a sticker that is printed first. */
    async addDrawing(
      file: string,
      drawing: Drawing,
      texts: TracedText[],
      gap: number,
      availableWidth: number,
    ) {
      const { art, lines, isColored: isColorful } = await readDrawing(drawing);
      const isSticker = isMulticolor([...drawing.shapes, ...texts]);
      const isColored =
        isColorful || isSticker || card !== null || texts.some(({ color }) => color !== '#000000');
      const usage = { isColored, isSticker, isPrintOnly: card !== null };
      const letterings = await letterAll(texts, drawing, usage);
      const svg: SvgSpec = {
        art,
        lines,
        cut: isSticker ? 'outline' : 'all',
        distance: isSticker ? STICKER_EDGE_MM : 0,
        isColored,
      };
      const hasShapes = drawing.shapes.length > 0;
      // Without shapes, the sheet that they were on tells where the texts are.
      const { width: w, height: h } = drawing;
      const sheet = shapePaths({ kind: 'box', radius: 0 }, w, h);
      const paths = !hasShapes ? sheet : isSticker ? silhouette(closedLines(drawing), svg.distance) : lines;
      add({ paths, notes: [] }, { file, svg, drawing }, gap, availableWidth, letterings, hasShapes);
    },
    /**
     * Other shapes for one that was traced, and texts in place of some. What did not change stays where it is, and as
     * large as it is.
     */
    async changeDrawing(id: number, drawing: Drawing, texts: TracedText[]) {
      const old = present.objects.find((o) => o.id === id);
      if (!old?.svg || !old.drawing) return;
      const { art, lines } = await readDrawing(drawing);
      // Lines of one color were only cut. With a second one there is something to print.
      const isNowMulticolor = isMulticolor([...drawing.shapes, ...texts]);
      const isColored = old.svg.isColored || (isNowMulticolor && !isMulticolor(old.drawing.shapes));
      const letterings = await letterAll(texts, drawing, {
        isColored,
        isSticker: old.svg.cut === 'outline',
        isPrintOnly: old.printOnly === true,
      });
      const hasShapes = drawing.shapes.length > 0;
      const origin = (o: DesignObject, mirror: boolean) =>
        placePaths(o, [{ closed: false, pts: [[0, 0]] }], mirror)[0]!.pts[0]!;
      step((c) => ({
        ...c,
        objects: c.objects.flatMap((o) => {
          if (o.id !== id || !o.svg) return [o];
          let next = o;
          if (hasShapes) {
            const changed = { ...o, drawing };
            next = { ...changed, ...recut(changed, { ...o.svg, art, lines, isColored }) };
            const [[x, y], [nx, ny]] = [origin(o, c.mirror), origin(next, c.mirror)];
            next = { ...next, across: tidy(next.across + x - nx), along: tidy(next.along + y - ny) };
          }
          const all = withTexts(next, letterings, hasShapes, c.mirror, newId);
          return c.card ? all : inside(all);
        }),
      }));
      if (texts.length)
        setSelection({ ids: [...(hasShapes ? [id] : []), ...letterings.map((o) => o.id)], isNew: false });
    },
    addShape(kind: Shape['kind'], radius: number, gap: number, availableWidth: number) {
      const isCircle = kind === 'ellipse';
      const shape = { kind, radius, isLocked: isCircle };
      add(
        { paths: shapePaths(shape, isCircle ? 50 : 80, 50), notes: [] },
        { file: '', shape },
        gap,
        availableWidth,
      );
    },
    async addImage(file: string, data: Uint8Array, gap: number, availableWidth: number) {
      const image = await readImage(data);
      outlined.current.add(image);
      add(await outlineImage(image), { file, image }, gap, availableWidth);
    },
    async addPhoto(file: string, data: Uint8Array) {
      const { width, height } = await loadPhoto(data);
      outlined.current.add(data);
      const shape: Shape = { kind: 'box', radius: 0, isLocked: false };
      const paths = shapePaths(shape, 100, round1((100 * height) / width));
      add({ paths, notes: [] }, { file, shape, photo: { data, zoom: 1, x: 0.5, y: 0.5 } }, 0, 0);
    },
    /** Another picture has another name too. */
    changePhoto: (id: number, to: Partial<Photo>, file?: string) =>
      change(id, `photo ${Object.keys(to)}`, ({ photo }) =>
        photo ? { photo: { ...photo, ...to }, ...(file && { file }) } : {},
      ),
    /** For the photo of each row. */
    addPhotoFrame() {
      const shape: Shape = { kind: 'box', radius: 0, isLocked: false };
      add({ paths: shapePaths(shape, 30, 40), notes: [] }, { file: '', shape, fromData: true }, 0, 0);
    },
    setFromData: (id: number, fromData: boolean) =>
      change(id, 'from data', () => ({ fromData: fromData || undefined })),
    /** Only of the row that is on the screen. */
    changeRow: (to: (row: CardRow) => CardRow, key: string) =>
      step(
        (c) => ({ ...c, data: { ...c.data, rows: c.data.rows.map((r, i) => (i === row ? to(r) : r)) } }),
        `${key} ${row}`,
      ),
    addQr: (words: string) => add({ paths: qrFrame(), notes: [] }, { file: '', qr: { text: words } }, 0, 0),
    changeQr: (id: number, text: string) => change(id, 'qr', () => ({ qr: { text } })),
    async addText(gap: number, availableWidth: number, words: string = t('Nama')) {
      // Script letters are nice to cut, but a card is read at 5 mm.
      const font = (card && BUILT_IN_FONTS.find((f) => f.id === 'Poppins Bold')) || BUILT_IN_FONTS[0]!;
      const spec = { ...NEW_TEXT, fontId: font.id, text: words };
      outlined.current.add(spec);
      add(await outline(spec, font), { file: '', text: { spec, scale: 1 } }, gap, availableWidth);
    },
    /** Replaces the objects by a copy for every row, with its words in their texts. Empty words leave a text out. */
    async makeForAll(from: DesignObject[], rows: string[][], gap: number, availableWidth: number) {
      const texts = from.filter((o) => o.text);
      const made = await Promise.all(
        rows.map(async (row) => {
          const group = from.length > 1 ? newId() : undefined;
          const members = await Promise.all(
            from.map((o) => {
              if (!o.text) return o;
              const words = row[texts.indexOf(o)];
              const font = fonts.find((f) => f.id === o.text!.spec.fontId)!;
              return words ? reworded(o, words, font, mirror) : null;
            }),
          );
          return members.flatMap((o) => {
            if (!o) return [];
            if (o.text) outlined.current.add(o.text.spec);
            const { group: _, ...rest } = o;
            return { ...rest, id: newId(), ...(group !== undefined && { group }) };
          });
        }),
      );
      const ids = from.map((o) => o.id);
      step((c) => {
        const others = c.objects.filter((o) => !ids.includes(o.id));
        const boxes = made.map(extent);
        const used = others.length ? extent(others) : null;
        const start = used ? used.y + used.h + gap : 0;
        const places = flowPlaces(boxes, gap, availableWidth);
        const placed = made.flatMap((members, i) =>
          members.map((o) => ({
            ...o,
            across: tidy(o.across - boxes[i]!.x + places[i]![0]),
            along: tidy(o.along - boxes[i]!.y + places[i]![1] + start),
          })),
        );
        return { ...c, objects: [...others, ...placed], pieces: rows.length };
      });
      setSelection({ ids: [], isNew: false });
    },
    /** Placed beside the design, because objects on top of each other would be cut twice. */
    duplicate(from: DesignObject[], gap: number, availableWidth: number) {
      const all = extent(from);
      const copies = regroup(from, newId);
      step((c) => {
        const size = { width: all.w, height: all.h, rotate: 0 as const };
        const spot = c.card ? besideOnCard(from) : findSpot(c.objects, size, gap, availableWidth);
        const placed = copies
          .map(({ hidden: _, ...o }) => ({
            ...o,
            across: tidy(o.across + spot.across - all.x),
            along: tidy(o.along + spot.along - all.y),
          }))
          .map(layoutIn(c));
        return { ...c, objects: [...c.objects, ...placed] };
      });
      setSelection({ ids: copies.map((o) => o.id), isNew: false });
    },
    remove: (ids: number[]) => step((c) => ({ ...c, objects: c.objects.filter((o) => !ids.includes(o.id)) })),
    show: (id: number) =>
      step((c) => ({
        ...c,
        objects: c.objects.map(({ hidden, ...o }) => (o.id === id || !hidden ? o : { ...o, hidden })),
      })),
    /**
     * Copies of the design follow from its size, so they would move with every change. Therefore the copies of what is
     * in `repeated` become objects of their own first. `places` tells where they are.
     */
    hide(ids: number[], places: Point[], repeated: number[]) {
      const next = all.map((o) => (ids.includes(o.id) ? { ...o, hidden: true } : o));
      const again = next.filter((o) => repeated.includes(o.id));
      const copied = places.slice(1).flatMap(([dx, dy]) =>
        regroup(again, newId).map((o) => ({
          ...o,
          across: tidy(o.across + dx),
          along: tidy(o.along + dy),
        })),
      );
      step((c) => ({ ...c, objects: [...next, ...copied], copies: places.length > 1 ? 1 : c.copies }));
    },
    select: useCallback((ids: number[]) => setSelection({ ids, isNew: false }), []),
    /** The members are listed together from now on, at the place of the first. */
    group() {
      const group = newId();
      step((c) => {
        const members = c.objects.filter((o) => chosenIds.includes(o.id)).map((o) => ({ ...o, group }));
        const objects = c.objects.filter((o) => !chosenIds.includes(o.id));
        objects.splice(
          c.objects.findIndex((o) => chosenIds.includes(o.id)),
          0,
          ...members,
        );
        return { ...c, objects };
      });
    },
    ungroup: () => changeChosen((all) => all.map(({ group: _, ...o }) => o)),
    /** The corner nearest to the start of the cut stays, so an object at the margin stays there. */
    setAngle: (id: number, degrees: number) => changeSeen(id, 'rotate', () => ({ rotate: degrees % 360 })),
    /** Around the middle. `from` and `key` are as for `move`. */
    rotate: useCallback(
      (from: DesignObject[], degrees: number, key: string) => replace(rotateItems(from, degrees), key),
      [replace],
    ),
    turn: () => changeChosen(turnItems),
    paint: (to: Pick<DesignObject, 'fill' | 'backing' | 'printOnly'>) =>
      step(
        (c) => ({ ...c, objects: c.objects.map((o) => (chosenIds.includes(o.id) ? { ...o, ...to } : o)) }),
        `paint ${Object.keys(to)} ${chosenIds}`,
      ),
    /** Changes one color in the pictures that have it. Without `into` it is again as in the file. */
    recolor: (color: string, into?: string) =>
      step((c) => {
        const change = (o: DesignObject): DesignObject => {
          const others = (o.recolored ?? []).filter((pair) => pair.color !== color);
          const recolored = into && into !== color ? [...others, { color, into }] : others;
          return { ...o, recolored: recolored.length ? recolored : undefined };
        };
        return {
          ...c,
          objects: c.objects.map((o) => (chosenIds.includes(o.id) && isPicture(o) ? change(o) : o)),
        };
      }, `recolor ${color} ${chosenIds}`),
    /** What is later in the list is printed over what is earlier. */
    stack: (to: 'front' | 'back') =>
      step((c) => {
        const moved = c.objects.filter((o) => chosenIds.includes(o.id));
        const others = c.objects.filter((o) => !chosenIds.includes(o.id));
        return { ...c, objects: to === 'front' ? [...others, ...moved] : [...moved, ...others] };
      }),
    align: (axis: 'x' | 'y', edge: 'min' | 'center' | 'max', within: Box) =>
      changeChosen((all) => alignItems(all, axis, edge, within)),
    /**
     * Brings the corner nearest to the start of the cut to a place, and all objects along. `from` is how they were
     * when the drag began, so rounding does not add up. `key` tells one drag from the next.
     */
    move: useCallback(
      (from: DesignObject[], to: { across?: number; along?: number }, key?: string) => {
        const all = extent(from);
        const [dx, dy] = [(to.across ?? all.x) - all.x, (to.along ?? all.y) - all.y];
        step(
          (c) => {
            const places = new Map(
              from
                .map((o) => ({ ...o, across: tidy(o.across + dx), along: tidy(o.along + dy) }))
                .map(layoutIn(c))
                .map(({ id, across, along }) => [id, { across, along }]),
            );
            const isSame = (o: DesignObject) => {
              const place = places.get(o.id);
              return !place || (place.across === o.across && place.along === o.along);
            };
            if (c.objects.every(isSame)) return c;
            return { ...c, objects: c.objects.map((o) => ({ ...o, ...places.get(o.id) })) };
          },
          key ?? `move ${from.map((o) => o.id)}`,
        );
      },
      [step],
    ),
    /** Changes one measure. The other follows, so nothing is stretched, except shapes that may be. */
    resize: (id: number, side: 'width' | 'height', mm: number) =>
      changeSeen(id, 'size', (o) => {
        const next =
          o.shape && !o.shape.isLocked
            ? drawn(o.shape, side === 'width' ? mm : o.width, side === 'height' ? mm : o.height)
            : resized(o, side, mm);
        if (!card) return next;
        // On a card the left upper corner stays, as in other editors.
        const [before, after] = [footprint(o), footprint({ ...o, ...next })];
        return {
          ...next,
          across: tidy(o.across + before.w - after.w),
          along: tidy(o.along + before.h - after.h),
        };
      }),
    /** The opposite corner stays where it was. `from` is as for `move`. */
    resizeCorner: useCallback(
      (from: DesignObject[], corner: Corner, scale: number, key: string) => {
        const all = extent(from);
        // Of a card only what lies on it is printed, so there things may go past the edge.
        const inside = (mm: number) => (isCard ? mm : Math.max(0, mm));
        const larger = from.map((o) => {
          const side = o.width >= o.height ? 'width' : 'height';
          // Alone it gets a round size. Together that would shift the objects against each other.
          const mm = from.length === 1 ? round1(o[side] * scale) : Math.max(0.1, tidy(o[side] * scale));
          const next = { ...o, ...resized(o, side, mm) };
          // As part of a drawing the corners grow too.
          if (next.shape && from.length > 1)
            Object.assign(
              next,
              drawn({ ...next.shape, radius: tidy(next.shape.radius * scale) }, next.width, next.height),
            );
          if (from.length === 1) {
            const fixed = cornerOf(frameAround([o]), opposite(corner));
            const now = cornerOf(frameAround([{ ...next, across: 0, along: 0 }]), opposite(corner));
            return {
              ...next,
              across: inside(tidy(fixed[0] - now[0])),
              along: inside(tidy(fixed[1] - now[1])),
            };
          }
          const [old, now] = [footprint(o), footprint(next)];
          const place = (fixed: number, at: number, size: number, newSize: number) =>
            inside(tidy(fixed + (at + size / 2 - fixed) * scale - newSize / 2));
          return {
            ...next,
            across: place(corner.x ? all.x : all.x + all.w, old.x, old.w, now.w),
            along: place(corner.y ? all.y : all.y + all.h, old.y, old.h, now.h),
          };
        });
        replace(larger, key);
      },
      [replace, isCard],
    ),
    changeShape: (id: number, to: Partial<Shape>) =>
      change(id, 'shape', ({ shape, width, height }) =>
        shape ? drawn({ ...shape, ...to }, width, height) : {},
      ),
    changeSvg: (id: number, to: Partial<Pick<SvgSpec, 'cut' | 'distance'>>) =>
      change(id, 'svg', (o) => {
        return o.svg ? recut(o, { ...o.svg, ...to }) : {};
      }),
    showSvgColors: (isColored: boolean) =>
      step((c) => ({
        ...c,
        objects: c.objects.map((o) =>
          o.svg && chosenIds.includes(o.id) ? { ...o, svg: { ...o.svg, isColored } } : o,
        ),
      })),
    changeText: (id: number, to: Partial<TextSpec>) =>
      changeSeen(id, 'text', ({ text }) =>
        text ? { text: { ...text, spec: { ...text.spec, ...to } } } : {},
      ),
    /** Without a width it goes on to the safe line. */
    setMaxWidth: (id: number, mm: number | undefined) =>
      change(id, 'max width', ({ text }) => {
        if (!text) return {};
        const { maxWidth: _, ...rest } = text;
        return { text: { ...rest, ...(mm !== undefined && { maxWidth: mm }) } };
      }),
    changeImage: (id: number, to: Partial<Omit<ImageSpec, 'data' | 'scale'>>) =>
      change(id, 'image', ({ image, box }) => {
        if (!image) return {};
        const more = (to.distance ?? image.distance) - image.distance;
        const larger = { x: box.x - more, y: box.y - more, w: box.w + 2 * more, h: box.h + 2 * more };
        return { image: { ...image, ...to }, box: larger, ...sizeOf(larger) };
      }),
    /** A font with the same id is replaced. */
    addFonts: (added: FontChoice[]) =>
      setFonts((all) => [...all.filter((f) => !added.some((a) => a.id === f.id)), ...added]),
    /** Uses less material, or fills it, around what is hidden. False when something does not fit. */
    pack(options: Omit<PackOptions, 'copies' | 'used'>) {
      const items = shown.filter((o) => o.paths.length);
      const used = objects.filter((o) => o.hidden && o.paths.length).map(footprint);
      const packed = pack(items, { ...options, copies, used });
      if (!packed) return false;
      const places = new Map(packed.items.slice(0, items.length).map((o) => [o.id, o]));
      const added: DesignObject[] = [];
      for (let i = items.length; i < packed.items.length; i += items.length)
        added.push(...regroup(packed.items.slice(i, i + items.length), newId));
      step((c) => ({
        ...c,
        copies: packed.copies,
        objects: [
          ...c.objects.map((o) => {
            const { across, along, rotate } = places.get(o.id) ?? o;
            return { ...o, across, along, rotate };
          }),
          ...added,
        ],
      }));
      return true;
    },
    toggleMirror: () => step((c) => ({ ...c, mirror: !c.mirror, objects: mirrorItems(c.objects) })),
    /** Replaces the design. As a step, so opening a project by mistake can be undone. */
    load: (content: Content) => {
      const next = withNewIds(content);
      show(content.card !== null);
      step(() => next);
    },
    /** What was open last time, unless something was made already. */
    restore: (content: Content, other: Content | null) => {
      const next = {
        history: start(withNewIds(content)),
        away: start(other ? withNewIds(other) : content.card ? EMPTY : EMPTY_CARD),
      };
      setWorks((w) =>
        [w.history, w.away].every(({ past, present }) => !past.length && present === emptyLike(present))
          ? next
          : w,
      );
      setSelection({ ids: [], isNew: false });
    },
  };
}
export type Design = ReturnType<typeof useDesign>;
