import { bounds, type Point, tidy } from '@jinka/core';
import { type Card, safeOf } from './card';
import { t, tKnown } from './i18n';
import { qrOf, SMALLEST_SQUARE_MM } from './qr';
import { type CardData, emptyFields, fillWords, hasFields } from './table';
import { anchorOf, onSameLine, sizeOf } from './textLines';
import type { DesignObject, Outlines, TextSpec } from './useDesign';

/** Text that would be smaller than this part of its size in the layout is too long. */
export const SMALLEST_TEXT = 0.6;

/** How what is seen of one card differs from the layout. */
export interface Filled {
  layout: DesignObject;
  /** Of the text as it is seen. */
  scale: number;
  isTooLong: boolean;
}
export interface Filling {
  data: CardData;
  row: number;
  card: Card;
  /** null as long as the font is not loaded. */
  lines: (spec: TextSpec, words: string) => Outlines | null;
}

/** From where the text is held to the safe line, or as far as it may be wide at all. */
export function roomFor(o: DesignObject, card: Card): number {
  if (!o.text) return 0;
  if (o.text.maxWidth !== undefined) return o.text.maxWidth;
  const { align } = o.text.spec;
  const [at, next] = anchorOf(o, false, align) as [Point, Point];
  const { x, y, w, h } = safeOf(card);
  const [low, high] = [
    [x, y],
    [x + w, y + h],
  ] as [Point, Point];
  /** `way` is 1 in the direction it is read, and -1 back. */
  const reach = (way: 1 | -1) =>
    Math.min(
      ...([0, 1] as const).map((axis) => {
        const step = (next[axis] - at[axis]) * way;
        if (Math.abs(step) < 1e-6) return Number.POSITIVE_INFINITY;
        return ((step > 0 ? high : low)[axis] - at[axis]) / step;
      }),
    );
  const room = { left: reach(1), right: reach(-1), center: 2 * Math.min(reach(1), reach(-1)) }[align];
  return Math.max(0, room);
}

/** The layout for one row of the table. Everything that is seen or printed of a card is made here. */
export function fill(o: DesignObject, f: Filling): DesignObject {
  const row = f.data.rows[f.row];
  const filled = { layout: o, scale: o.text?.scale ?? 1, isTooLong: false };
  if (o.qr) {
    const words = row ? fillWords(o.qr.text, f.data, f.row) : o.qr.text;
    return { ...o, letters: qrOf(words)?.letters ?? [], filled };
  }
  if (!row) return o;
  if (o.fromData) {
    const { photo: _, ...frame } = o;
    return { ...frame, ...(row.photo && { photo: row.photo }), filled };
  }
  const { text } = o;
  if (!text || !hasFields(text.spec.text)) return o;
  const outlines = f.lines(text.spec, fillWords(text.spec.text, f.data, f.row));
  if (!outlines) return o;
  if (!outlines.paths.length) return { ...o, ...outlines, filled };
  const box = bounds(outlines.paths);
  const room = roomFor(o, f.card);
  const width = box.w * text.scale;
  const scale = text.scale * Math.min(1, Math.max(SMALLEST_TEXT, room / width));
  const shown = { ...o, ...outlines, box, ...sizeOf(box, scale), text: { ...text, scale } };
  return {
    ...onSameLine(o, shown, false, text.spec.align),
    filled: { layout: o, scale, isTooLong: width * SMALLEST_TEXT > room + 0.05 },
  };
}

/** The layout again, with what was changed of the card that is seen. */
export function unfill({ filled, ...o }: DesignObject, card: Card): DesignObject {
  if (!filled) return o;
  const { layout } = filled;
  const { letters: _, photo: __, ...rest } = o;
  const back = {
    ...rest,
    notes: layout.notes,
    ...(layout.letters && { letters: layout.letters }),
    ...(layout.photo && { photo: layout.photo }),
  };
  if (!o.text || !layout.text) return back;
  const { scale } = o.text;
  const isSameSize = scale === filled.scale;
  const { width, height } = isSameSize ? layout : sizeOf(layout.box, scale);
  const text = { ...o.text, scale: isSameSize ? layout.text.scale : scale };
  const sized = { ...back, paths: layout.paths, box: layout.box, width, height, text };
  const placed = onSameLine(o, sized, false, o.text.spec.align);
  const next = { ...placed, across: tidy(placed.across), along: tidy(placed.along) };
  // A size that was chosen by hand is kept, also where it goes past the safe line.
  return isSameSize || o.width <= roomFor(next, card)
    ? next
    : { ...next, text: { ...text, maxWidth: tidy(o.width) } };
}

const nameIn = (o: DesignObject) => o.text!.spec.text.trim().replace(/\s+/g, ' ');
/** What is wrong with one card, in a few words each. `objects` are filled in. */
export function problemsOf(objects: DesignObject[], data: CardData, row: number): string[] {
  const shown = objects.filter((o) => !o.hidden);
  const templates = shown.flatMap((o) => o.text?.spec.text ?? o.qr?.text ?? []);
  const hasRow = row < data.rows.length;
  if (!hasRow && (templates.some(hasFields) || shown.some((o) => o.fromData)))
    return [t('tabel datanya masih kosong')];
  const empty = hasRow ? emptyFields(templates, data, row) : [];
  const words = (template: string) => (hasRow ? fillWords(template, data, row) : template);
  const others = shown.flatMap((o) => {
    if (o.fromData) return o.photo ? [] : [t('foto')];
    if (o.qr) {
      const said = words(o.qr.text);
      const code = qrOf(said);
      if (!code) return said.trim() ? [t('isi QR terlalu panjang')] : empty.length ? [] : [t('QR kosong')];
      return o.width / code.squares < SMALLEST_SQUARE_MM ? [t('QR terlalu kecil')] : [];
    }
    return [
      ...(o.filled?.isTooLong ? [t('{name} terlalu panjang', { name: nameIn(o) })] : []),
      ...(o.text ? o.notes.map(tKnown) : []),
    ];
  });
  return [...new Set([...empty, ...others])];
}
