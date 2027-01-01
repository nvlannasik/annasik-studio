import { type Box, bounds, outlineAround, type Path, placePaths } from '@jinka/core';
import type { TextFont } from '@jinka/text';
import { BUILT_IN_FONTS, type FontChoice } from './fonts';
import type { Text } from './i18n';
import type { DesignObject, Outlines, TextSpec } from './useDesign';

export const NEW_TEXT: Omit<TextSpec, 'text'> = {
  fontId: BUILT_IN_FONTS[0]!.id,
  letterSpacing: 0,
  stretch: 1,
  lineHeight: 1.2,
  align: 'center',
  weld: true,
  cut: 'text',
  outline: 0,
};

export const round1 = (n: number) => Math.max(0.1, Math.round((n || 1) * 10) / 10);
export const sizeOf = (box: Box, scale = 1) => ({
  width: round1(box.w * scale),
  height: round1(box.h * scale),
});

let engine: typeof import('@jinka/text') | undefined;
const loaded = new WeakMap<FontChoice, TextFont>();
/** The font engine is only loaded once there is text. */
export async function loadLetters(choice: FontChoice) {
  engine = await import('@jinka/text');
  if (!loaded.has(choice)) loaded.set(choice, engine.loadFont(await choice.load()));
}

/** For the last texts only: with 200 rows they are large, and each step of undo has texts of its own. */
const made = new Map<TextSpec, Map<string, Outlines>>();
const MOST_TEXTS = 12;
/** With other words than those of the spec. null as long as its font is not loaded. */
export function outlineNow(spec: TextSpec, words: string, choice: FontChoice): Outlines | null {
  const known = made.get(spec)?.get(words);
  if (known) return known;
  const font = loaded.get(choice);
  if (!engine || !font) return null;
  const { paths: letters, missing } = engine.textToPaths(font, { ...spec, text: words });
  const around = spec.cut === 'text' || !letters.length ? [] : outlineAround(letters, spec.outline);
  const paths = spec.cut === 'outline' ? around : [...letters, ...around];
  const outlines = {
    paths,
    letters: around.length ? letters : [],
    notes: missing.length ? [`${'Font ini tidak punya huruf' satisfies Text}: ${missing.join(' ')}`] : [],
  };
  if (!made.has(spec)) {
    made.set(spec, new Map());
    if (made.size > MOST_TEXTS) made.delete(made.keys().next().value!);
  }
  made.get(spec)!.set(words, outlines);
  return outlines;
}

export async function outline(spec: TextSpec, choice: FontChoice): Promise<Outlines> {
  await loadLetters(choice);
  return outlineNow(spec, spec.text, choice)!;
}

/** Where a text is held, on the line it stands on, and a point 1 mm further in the direction it is read. */
export function anchorOf(o: DesignObject, mirror: boolean, align: TextSpec['align']): Path['pts'] {
  const { x, y, w, h } = o.box;
  const at = { left: x, center: x + w / 2, right: x + w }[align];
  // Only its size counts, and there may be no letters now.
  const corners: Path[] = [
    {
      closed: false,
      pts: [
        [x, y],
        [x + w, y + h],
      ],
    },
  ];
  const further = at + (w || 1) / (o.width || 1);
  const pts: Path['pts'] = [
    // The letters stand on 0.
    [at, 0],
    [further, 0],
  ];
  return placePaths({ ...o, paths: corners }, [{ closed: false, pts }], mirror)[0]!.pts;
}

/** Moves a text whose words have changed back to the line it stood on, with the same edge or middle. */
export function onSameLine(
  before: DesignObject,
  after: DesignObject,
  mirror: boolean,
  align: TextSpec['align'],
): DesignObject {
  const [[fromX, fromY], [toX, toY]] = [
    anchorOf(before, mirror, align)[0]!,
    anchorOf(after, mirror, align)[0]!,
  ];
  return { ...after, across: after.across + fromX - toX, along: after.along + fromY - toY };
}

/** The same text object with other words, in letters of the same size, on the same line and around the same middle. */
export async function reworded(
  o: DesignObject,
  words: string,
  font: FontChoice,
  mirror: boolean,
): Promise<DesignObject> {
  const text = { ...o.text!, spec: { ...o.text!.spec, text: words } };
  const outlines = await outline(text.spec, font);
  // Without letters nothing is cut, and the notes tell why.
  if (!outlines.paths.length || !o.paths.length) return { ...o, text, ...outlines };
  const box = bounds(outlines.paths);
  return onSameLine(o, { ...o, text, ...outlines, box, ...sizeOf(box, text.scale) }, mirror, 'center');
}
