import { type Box, bounds, type Path, type Point, placePaths } from '@jinka/core';
import type { Text } from './i18n';
import { isPicture } from './pictures';
import type { DesignObject } from './useDesign';

/** One color of an object, on the material but not counting the margin. */
export interface Layer {
  paths: Path[];
  color: string;
  rule: 'nonzero' | 'evenodd';
  /** Ends where the blade cuts, so the color must go on a little further. */
  isCut: boolean;
}

/** What is printed in a color that was picked, the lowest first. */
export function layersOf(object: DesignObject, mirror: boolean): Layer[] {
  const { fill, backing, letters, paths, image, photo, fromData, text, qr, svg, printOnly } = object;
  if (image || photo || fromData) return [];
  const isCut = !printOnly;
  const layer = (all: Path[], color: string | undefined, isCut: boolean): Layer[] => {
    const closed = all.filter((p) => p.closed);
    if (!color || !closed.length) return [];
    // An SVG says nothing reliable about the direction of its holes.
    const rule = text ? 'nonzero' : 'evenodd';
    return [{ paths: placePaths(object, closed, mirror), color, rule, isCut }];
  };
  if (hasBacking(object))
    return [...layer(paths, backing, isCut), ...(text || qr ? layer(letters ?? [], fill, false) : [])];
  return svg?.isColored ? [] : layer(paths, fill, isCut);
}
/** Whether there is a line around it, with room for another color. */
export const hasBacking = ({ text, qr, svg }: DesignObject) =>
  qr !== undefined || (text ? text.spec.cut !== 'text' : svg?.isColored === true && svg.cut === 'outline');
/** What is hidden was cut before, so further copies are none of its business. */
export const placesOf = (o: DesignObject, places: Point[]): Point[] => (o.hidden ? [[0, 0]] : places);
export const isPrintable = (o: DesignObject) => isPicture(o) || layersOf(o, false).length > 0;

/** What the object may cover in print, in mm from the start of the cut. The colors of an SVG can go past its lines. */
export function printBoxOf(object: DesignObject, mirror: boolean, margin: number): Box {
  const areas = [object.box, ...(object.svg?.isColored ? [object.svg.art.region] : [])].map(
    ({ x, y, w, h }): Path => ({
      closed: true,
      pts: [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ],
    }),
  );
  const b = bounds(placePaths(object, areas, mirror));
  return { ...b, x: b.x + margin, y: b.y + margin };
}

/** Adds the lines to the current path. Skips points closer than half a pixel, like `stroke`. */
export function trace(g: CanvasRenderingContext2D, paths: Path[], at: (q: Point) => Point) {
  g.beginPath();
  for (const { pts } of paths) {
    let [x, y] = at(pts[0]!);
    g.moveTo(x, y);
    for (const q of pts) {
      const [nx, ny] = at(q);
      if (Math.hypot(nx - x, ny - y) < 0.5) continue;
      g.lineTo(nx, ny);
      [x, y] = [nx, ny];
    }
    g.closePath();
  }
}

/** Something that is neither cut nor printed gets a dashed line in `none`, so it can still be found. What is hidden is
 * a shadow, to show which part of the material is used. */
export function paint(
  g: CanvasRenderingContext2D,
  object: DesignObject,
  mirror: boolean,
  none: string,
  at: (q: Point) => Point,
) {
  const layers = object.hidden ? [] : layersOf(object, mirror);
  for (const { paths, color, rule } of layers) {
    trace(g, paths, at);
    g.fillStyle = color;
    g.fill(rule);
  }
  if (!object.hidden && (!object.printOnly || isPicture(object) || layers.length)) return;
  trace(g, placePaths(object, object.paths, mirror), at);
  if (object.hidden) {
    g.save();
    g.globalAlpha *= 0.15;
    g.fillStyle = none;
    g.fill();
    g.restore();
  }
  g.strokeStyle = none;
  g.lineWidth = 1;
  g.setLineDash([3, 3]);
  g.stroke();
  g.setLineDash([]);
}

/** Below this difference between the strongest and the weakest channel it is a gray. */
const GRAY = 28;
/** Where each name ends, by hue in degrees. */
const HUES = [
  [15, 'merah'],
  [42, 'jingga'],
  [70, 'kuning'],
  [175, 'hijau'],
  [200, 'biru muda'],
  [255, 'biru'],
  [295, 'ungu'],
  [345, 'merah muda'],
  [360, 'merah'],
] as const satisfies readonly (readonly [number, Text])[];

/** What people call a color, to find the right roll. From #rrggbb. */
export function colorName(hex: string): Text {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ];
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const range = most - least;
  const light = (most + least) / 2;
  if (most < 48) return 'hitam';
  if (range < GRAY) return light > 215 ? 'putih' : light < 60 ? 'hitam' : 'abu-abu';
  const sector = most === r ? (g - b) / range : most === g ? 2 + (b - r) / range : 4 + (r - g) / range;
  const hue = (sector * 60 + 360) % 360;
  const name = HUES.find(([end]) => hue <= end)![1];
  if (name === 'jingga' && light < 100) return 'cokelat';
  return name === 'merah' && light > 185 ? 'merah muda' : name;
}
