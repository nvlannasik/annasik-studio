import { type CurveNode, type JoinedColor, MAX_LAYERS, type Path, type Point } from '@jinka/core';
import { fromBase64, toBase64 } from './base64';
import type { Card } from './card';
import { BUILT_IN_FONTS } from './fonts';
import { t } from './i18n';
import { qrFrame } from './qr';
import type { Settings } from './settings';
import { type CardData, MOST_ROWS, NO_DATA } from './table';
import type { Drawing } from './traced';
import {
  type Content,
  type DesignObject,
  type ImageSpec,
  type LayerSpec,
  type MockupSpec,
  NO_LAYERS,
  NO_MOCKUP,
  type Photo,
  type Shape,
  type ShirtPlace,
  type SvgSpec,
} from './useDesign';

/** What a project remembers of the settings. The rest belongs to the machine, not to the design. */
export type Material = Pick<
  Settings,
  'materialWidth' | 'isSheet' | 'materialLength' | 'margin' | 'gap' | 'weedBox' | 'printCut' | 'hasMarks'
>;
export interface Project extends Content {
  material: Material;
  /** Fonts that are used and do not come with the app. */
  fonts: { id: string; name: string; data: Uint8Array }[];
}

/**
 * Older versions of the app would open a card as a design, without its size and sides. Version 2 was a card without a
 * table.
 */
const VERSION = { design: 1, card: 3 };

export function writeProject(project: Project): string {
  const fonts = project.fonts.map((font) => ({ ...font, data: toBase64(font.data) }));
  const objects = project.objects.map(({ image, photo, drawing, ...o }) => ({
    ...o,
    ...(image && { image: { ...image, data: toBase64(image.data) } }),
    ...(photo && { photo: { ...photo, data: toBase64(photo.data) } }),
    ...(drawing && { drawing: { ...drawing, photo: toBase64(drawing.photo) } }),
  }));
  const place = <T extends ShirtPlace>({ photo, ...rest }: T) =>
    photo ? { ...rest, photo: { ...photo, data: toBase64(photo.data) } } : rest;
  const mockup = { ...place(project.mockup), back: place(project.mockup.back) };
  const rows = project.data.rows.map(({ photo, ...row }) => ({
    ...row,
    ...(photo && { photo: { ...photo, data: toBase64(photo.data) } }),
  }));
  return JSON.stringify({
    app: 'annasik-studio',
    version: project.card ? VERSION.card : VERSION.design,
    ...project,
    objects,
    mockup,
    data: project.card ? { ...project.data, rows } : undefined,
    fonts,
  });
}

export function readProject(text: string): Project {
  let file: Raw = {};
  try {
    file = Object(JSON.parse(text));
  } catch {
    // Refused below, like any other file that is not a project.
  }
  if (file.app !== 'annasik-studio') throw new Error(t('File ini bukan proyek Annasik Studio.'));
  if (Number(file.version) > VERSION.card)
    throw new Error(t('Proyek ini dibuat dengan versi app yang lebih baru. Perbarui app, lalu buka lagi.'));
  return parseProject(file);
}

type Raw = Record<string, unknown>;

/** Checks everything, because a file can come from anywhere. Unknown fields are left out. */
export function parseProject(raw: unknown): Project {
  const p = object(raw);
  const fonts = list(p.fonts).map((value) => {
    const f = object(value);
    return { id: string(f.id), name: string(f.name), data: bytes(f.data) };
  });
  const fontIds = new Set([...BUILT_IN_FONTS, ...fonts].map((f) => f.id));
  const m = object(p.material);
  // Not in projects from before this existed.
  const card = p.card === undefined || p.card === null ? null : parseCard(object(p.card));
  return {
    objects: list(p.objects).map((value) => parseObject(object(value), fontIds, card !== null)),
    mirror: boolean(p.mirror),
    copies: check(number(p.copies, 1, 500), Number.isInteger),
    // Not in projects from before this existed.
    pieces: check(number(p.pieces ?? 1, 1, 500), Number.isInteger),
    layers: p.layers === undefined ? NO_LAYERS : parseLayers(object(p.layers)),
    mockup: p.mockup === undefined ? NO_MOCKUP : parseMockup(object(p.mockup)),
    card,
    data: !card || p.data === undefined ? NO_DATA : parseData(object(p.data)),
    material: {
      materialWidth: number(m.materialWidth, 10, 5000),
      isSheet: boolean(m.isSheet),
      materialLength: number(m.materialLength, 10, 5000),
      margin: number(m.margin, 0, 500),
      gap: number(m.gap, 0, 500),
      // Not in projects from before this existed.
      weedBox: boolean(m.weedBox ?? false),
      printCut: boolean(m.printCut ?? false),
      hasMarks: boolean(m.hasMarks ?? false),
    },
    fonts,
  };
}

const parseCard = (c: Raw): Card => ({
  width: number(c.width, 20, 300),
  height: number(c.height, 20, 300),
  radius: number(c.radius, 0, 50),
  hasBack: boolean(c.hasBack),
});

function parseData(d: Raw): CardData {
  const columns = list(d.columns).map(string);
  const rows = check(list(d.rows), (rows) => rows.length <= MOST_ROWS).map((value) => {
    const row = object(value);
    return {
      cells: list(row.cells).map(string),
      ...(row.photo !== undefined && { photo: parsePhoto(object(row.photo)) }),
    };
  });
  return {
    columns,
    rows,
    firstNumber: check(number(d.firstNumber, 0, 1e6), Number.isInteger),
    digits: check(number(d.digits, 1, 8), Number.isInteger),
  };
}

const parseLayers = (l: Raw): LayerSpec => ({
  isOn: boolean(l.isOn),
  count: check(number(l.count, 0, MAX_LAYERS), Number.isInteger),
  overlap: number(l.overlap, 0, 3),
  hasFrame: boolean(l.hasFrame),
  order: list(l.order).map(color),
  skipped: list(l.skipped).map(color),
  // Not in projects from before this existed.
  joined: list(l.joined ?? []).map(parsePair),
});
const parsePair = (value: unknown): JoinedColor => {
  const pair = object(value);
  return { color: color(pair.color), into: color(pair.into) };
};

function parseMockup(m: Raw): MockupSpec {
  return {
    color: color(m.color),
    chest: number(m.chest, 100, 2000),
    ...parsePlace(m),
    // Not in projects from before this existed.
    back: m.back === undefined ? NO_MOCKUP.back : parsePlace(object(m.back)),
  };
}

function parsePlace(m: Raw): ShirtPlace {
  const place = { x: number(m.x, -2000, 2000), y: number(m.y, -2000, 2000) };
  if (m.photo === undefined) return place;
  const photo = object(m.photo);
  const left = number(photo.left, 0, 1);
  const right = check(number(photo.right, 0, 1), (n) => n > left);
  return { ...place, photo: { data: bytes(photo.data), left, right, collar: number(photo.collar, 0, 1) } };
}

/** Only what is cut may not lie past the edge. A field on a card can be longer than what comes in its place. */
function parseObject(o: Raw, fontIds: Set<string>, isOnCard: boolean): DesignObject {
  const least = isOnCard ? -5000 : 0;
  return {
    id: number(o.id),
    file: string(o.file),
    notes: list(o.notes).map(string),
    paths: list(o.paths).map(parsePath),
    box: parseBox(object(o.box)),
    width: number(o.width, 0.1),
    height: number(o.height, 0.1),
    rotate: check(number(o.rotate, 0), (degrees) => degrees < 360),
    across: number(o.across, least),
    along: number(o.along, least),
    ...(o.group !== undefined && { group: number(o.group) }),
    ...(o.printOnly !== undefined && { printOnly: boolean(o.printOnly) }),
    ...(o.onBack !== undefined && { onBack: boolean(o.onBack) }),
    ...(o.cardBack !== undefined && { cardBack: boolean(o.cardBack) }),
    ...(o.hidden !== undefined && { hidden: boolean(o.hidden) }),
    ...(o.fill !== undefined && { fill: color(o.fill) }),
    ...(o.backing !== undefined && { backing: color(o.backing) }),
    ...(o.recolored !== undefined && { recolored: list(o.recolored).map(parsePair) }),
    ...(o.letters !== undefined && { letters: list(o.letters).map(parsePath) }),
    ...(o.text !== undefined && { text: parseText(object(o.text), fontIds) }),
    ...(o.svg !== undefined && { svg: parseSvg(object(o.svg)) }),
    ...(o.drawing !== undefined && { drawing: parseDrawing(object(o.drawing)) }),
    ...(o.shape !== undefined && { shape: parseShape(object(o.shape)) }),
    ...(o.image !== undefined && { image: parseImage(object(o.image)) }),
    ...(o.photo !== undefined && { photo: parsePhoto(object(o.photo)) }),
    ...(o.fromData !== undefined && { fromData: boolean(o.fromData) }),
    ...(o.qr !== undefined && { qr: { text: string(object(o.qr).text) }, paths: qrFrame() }),
  };
}

function parseText(text: Raw, fontIds: Set<string>): NonNullable<DesignObject['text']> {
  const s = object(text.spec);
  return {
    scale: check(number(text.scale, 0), (n) => n > 0),
    ...(text.maxWidth !== undefined && { maxWidth: number(text.maxWidth, 0.1, 5000) }),
    spec: {
      text: string(s.text),
      fontId: check(string(s.fontId), (id) => fontIds.has(id)),
      letterSpacing: number(s.letterSpacing, -0.5, 2),
      // Not in projects from before this existed.
      stretch: number(s.stretch ?? 1, 0.1, 10),
      lineHeight: number(s.lineHeight, 0.2, 5),
      align: oneOf(s.align, ['left', 'center', 'right']),
      weld: boolean(s.weld),
      // Not in projects from before this existed.
      cut: oneOf(s.cut ?? 'text', ['text', 'both', 'outline']),
      outline: number(s.outline ?? 0, 0, 1000),
    },
  };
}

const parseBox = (box: Raw) => ({
  x: number(box.x),
  y: number(box.y),
  w: number(box.w, 0),
  h: number(box.h, 0),
});

function parseSvg(svg: Raw): SvgSpec {
  const art = object(svg.art);
  const region = parseBox(object(art.region));
  return {
    // Not trusted: `svgPicture.ts` cleans it each time it is loaded.
    art: { source: string(art.source), region: check(region, ({ w, h }) => w > 0 && h > 0) },
    lines: list(svg.lines).map(parsePath),
    cut: oneOf(svg.cut, ['all', 'outline']),
    distance: number(svg.distance, 0),
    isColored: boolean(svg.isColored),
  };
}

const parseShape = (shape: Raw): Shape => ({
  kind: oneOf(shape.kind, ['box', 'ellipse']),
  radius: number(shape.radius, 0, 5000),
  isLocked: boolean(shape.isLocked),
});

const parseImage = (image: Raw): ImageSpec => ({
  data: bytes(image.data),
  mode: oneOf(image.mode, ['alpha', 'dark', 'background']),
  sensitivity: number(image.sensitivity, 0.01, 0.99),
  scale: check(number(image.scale, 0), (n) => n > 0),
  distance: number(image.distance, 0, 50),
  speck: number(image.speck, 0, 50),
  fillHoles: boolean(image.fillHoles),
});

const parsePhoto = (photo: Raw): Photo => ({
  data: bytes(photo.data),
  zoom: number(photo.zoom, 1, 5),
  x: number(photo.x, 0, 1),
  y: number(photo.y, 0, 1),
});

const parseDrawing = (drawing: Raw): Drawing => ({
  width: number(drawing.width, 0.1, 5000),
  height: number(drawing.height, 0.1, 5000),
  photo: bytes(drawing.photo),
  shapes: list(drawing.shapes).map((value) => {
    const shape = object(value);
    return { color: color(shape.color), curves: list(shape.curves).map((c) => list(c).map(parseNode)) };
  }),
});
const parseNode = (value: unknown): CurveNode => {
  const node = object(value);
  return {
    at: parsePoint(node.at),
    before: parsePoint(node.before),
    after: parsePoint(node.after),
    isSmooth: boolean(node.isSmooth),
  };
};

const parsePoint = (q: unknown): Point => {
  const [x, y] = list(q);
  return [number(x), number(y)];
};
function parsePath(value: unknown): Path {
  const path = object(value);
  const pts = list(path.pts).map(parsePoint);
  return { closed: boolean(path.closed), pts: check(pts, () => pts.length > 0) };
}

function check<T>(value: T, isValid: (value: T) => boolean): T {
  if (!isValid(value)) throw new Error(t('File proyek ini rusak dan tidak bisa dibuka.'));
  return value;
}
const number = (value: unknown, min = -1e6, max = 1e6) =>
  check(value as number, (n) => typeof n === 'number' && n >= min && n <= max);
const string = (value: unknown) => check(value as string, (s) => typeof s === 'string');
const color = (value: unknown) => check(string(value), (s) => /^#[0-9a-f]{6}$/.test(s));
const boolean = (value: unknown) => check(value as boolean, (b) => typeof b === 'boolean');
const list = (value: unknown) => check(value as unknown[], Array.isArray);
const object = (value: unknown) =>
  check(value as Raw, (o) => typeof o === 'object' && o !== null && !Array.isArray(o));
const oneOf = <T>(value: unknown, options: T[]) => check(value as T, (v) => options.includes(v));

/** Bytes in the browser copy, text in a file. */
function bytes(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value;
  try {
    return fromBase64(string(value));
  } catch {
    return check(new Uint8Array(), () => false);
  }
}
