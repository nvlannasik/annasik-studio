import {
  bounds,
  copyPlaces,
  extent,
  footprint,
  joinColors,
  mirrorItems,
  type PackOptions,
  type Path,
  type Point,
  pack,
  type Separation,
} from '@jinka/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { colorName, layersOf, printBoxOf, trace } from './colors';
import { t } from './i18n';
import { drawPicture, isPicture, outlineImage } from './pictures';
import type { Tasks } from './separate.worker';
import { loadArt } from './svgPicture';
import type { DesignObject, LayerSpec } from './useDesign';

/** The design is drawn this fine before it is split. */
const PIXELS_PER_MM = 20;
const MAX_PIXELS = 2400;
/** Typing or dragging should not start it over and over. */
const DELAY_MS = 200;

let worker: Worker | undefined;
let count = 0;
const waiting = new Map<number, { resolve: (value: never) => void; reject: (e: Error) => void }>();

export function inWorker<N extends keyof Tasks>(
  name: N,
  ...args: Parameters<Tasks[N]>
): Promise<ReturnType<Tasks[N]>> {
  if (!worker) {
    worker = new Worker(new URL('./separate.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: [id, value, problem] }: MessageEvent<[number, never, string?]>) => {
      const { resolve, reject } = waiting.get(id)!;
      waiting.delete(id);
      if (problem) reject(new Error(problem));
      else resolve(value);
    };
    worker.onerror = () => {
      for (const { reject } of waiting.values())
        reject(new Error(t('Warna desain tidak bisa dipisahkan. Muat ulang halaman, lalu coba lagi.')));
      waiting.clear();
    };
  }
  const id = ++count;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker!.postMessage([id, name, args]);
  });
}

/** Has nothing that could be split into colors. */
export const isUnpainted = (o: DesignObject) => !isPicture(o) && !layersOf(o, false).length;

/**
 * The design as it will look on the shirt, upright and not mirrored. null when there is nothing in color. `mirror`
 * tells whether the objects are mirrored now. `scale` is the size of a pixel in mm. What is not `isDrawn` leaves its
 * place empty.
 */
export async function drawDesign(
  objects: DesignObject[],
  mirror: boolean,
  isDrawn: (object: DesignObject) => boolean = () => true,
): Promise<{ pixels: ImageData; scale: number } | null> {
  const painted = (mirror ? mirrorItems(objects) : objects).filter((o) => !isUnpainted(o));
  if (!painted.length) return null;
  const all = extent(
    painted.map((o) => {
      const { x, y, w, h } = printBoxOf(o, false, 0);
      return { across: x, along: y, width: w, height: h, rotate: 0 };
    }),
  );
  const k = Math.min(PIXELS_PER_MM, MAX_PIXELS / Math.max(all.w, all.h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(all.w * k));
  canvas.height = Math.max(1, Math.ceil(all.h * k));
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  // Across grows to the left and along grows up, seen from the front.
  const at = ([across, along]: Point): Point => [(all.x + all.w - across) * k, (all.y + all.h - along) * k];
  for (const object of painted.filter(isDrawn)) {
    for (const { paths, color, rule } of layersOf(object, false)) {
      trace(g, paths, at);
      g.fillStyle = color;
      g.fill(rule);
    }
    if (object.svg) await loadArt(object.svg.art);
    // Without its background, and without the edge around the shape.
    const shape = object.image && (await outlineImage({ ...object.image, distance: 0 })).paths;
    const { x, y, w, h } = footprint(object);
    const middle = at([x + w / 2, y + h / 2]);
    if (isPicture(object)) drawPicture(g, object, { middle, scale: k, turn: 0, mirror: false }, shape);
  }
  return { pixels: g.getImageData(0, 0, canvas.width, canvas.height), scale: 1 / k };
}

/** The colors as they are cut and pressed: the first one lies directly on the shirt. */
const orderOf = (palette: string[], order: string[]) =>
  palette.every((color) => order.includes(color))
    ? palette.toSorted((a, b) => order.indexOf(a) - order.indexOf(b))
    : palette;

/** The same list as before when it still holds the same objects. */
export function useSame<T>(objects: T[]): T[] {
  const last = useRef(objects);
  if (!hasSame(last.current, objects)) last.current = objects;
  return last.current;
}
export const hasSame = (a: unknown[], b: unknown[]) =>
  a.length === b.length && a.every((object, i) => object === b[i]);

interface DesignColors extends Separation {
  /** Size of a pixel in mm. */
  scale: number;
  /** 1 for every pixel of what is on the back of the shirt. Absent when nothing is. */
  onBack?: Uint8Array;
}
export interface ColorLayers {
  /** Every color of the design in the order of cutting. The last known ones while `isBusy`. */
  colors: string[];
  /** What was found in the design, before some were joined. */
  all: string[];
  /** The design in these colors. */
  picture: DesignColors | null;
  /** What is cut for each color that is not skipped. null while it is being worked out. */
  layers: DesignObject[] | null;
  isBusy: boolean;
}

/** One cut per color of the design. Nothing happens while `isOn` is false. */
export function useLayers(
  design: { shown: DesignObject[]; mirror: boolean; layers: LayerSpec },
  isOn: boolean,
  gap: number,
  onError: (e: unknown) => void,
): ColorLayers {
  const { shown, mirror } = design;
  const { count, overlap, hasFrame, order, skipped, joined } = design.layers;
  const report = useRef(onError);
  report.current = onError;

  const objects = useSame(isOn ? shown.filter((o) => !o.printOnly && o.paths.length) : []);
  const wanted = useMemo(() => ({ objects, mirror, count }), [objects, mirror, count]);
  const [split, setSplit] = useState<{ of: typeof wanted; picture: DesignColors | null } | null>(null);
  useEffect(() => {
    if (!isOn) return;
    let isGone = false;
    const timer = setTimeout(async () => {
      let picture: DesignColors | null = null;
      try {
        const { objects, mirror, count } = wanted;
        const drawn = await drawDesign(objects, mirror);
        if (isGone) return;
        if (drawn) {
          const { pixels, scale } = drawn;
          const behind =
            objects.some((o) => o.onBack) && (await drawDesign(objects, mirror, (o) => o.onBack === true));
          picture = {
            ...(await inWorker('separate', pixels, { scale, ...(count && { count }) })),
            scale,
            ...(behind && {
              onBack: Uint8Array.from({ length: pixels.width * pixels.height }, (_, i) =>
                Number(behind.pixels.data[i * 4 + 3]! >= 128),
              ),
            }),
          };
        }
      } catch (e) {
        if (!isGone) report.current(e);
      }
      if (!isGone) setSplit({ of: wanted, picture });
    }, DELAY_MS);
    return () => {
      isGone = true;
      clearTimeout(timer);
    };
  }, [isOn, wanted]);

  const found = split?.picture;
  const picture = useMemo(() => (found ? joinColors(found, joined) : null), [found, joined]);
  const colors = useMemo(() => orderOf(picture?.palette ?? [], order), [picture, order]);
  const kept = colors.filter((color) => !skipped.includes(color)).join();
  const task = useMemo(
    () => (split?.of === wanted ? { picture, kept: kept ? kept.split(',') : [], overlap } : null),
    [split, wanted, picture, kept, overlap],
  );
  const [lines, setLines] = useState<{ of: typeof task; paths: Path[][] } | null>(null);
  useEffect(() => {
    if (!task) return;
    let isGone = false;
    const { picture, kept, overlap } = task;
    const labels = kept.map((color) => picture!.palette.indexOf(color) + 1);
    const work =
      picture && kept.length
        ? inWorker('layerPaths', picture, labels, { scale: picture.scale, overlap })
        : Promise.resolve([]);
    work.then(
      (paths) => {
        if (!isGone) setLines({ of: task, paths });
      },
      (e) => {
        if (!isGone) report.current(e);
      },
    );
    return () => {
      isGone = true;
    };
  }, [task]);

  const isDone = task !== null && lines?.of === task;
  // The distance only matters for the frame, so a change of it does not make other layers new.
  const around = hasFrame ? gap : null;
  const layers = useMemo(
    () => (isOn && isDone && task && lines ? toObjects(task.kept, lines.paths, around) : null),
    [isOn, isDone, task, lines, around],
  );
  return { colors, all: found?.palette ?? [], picture, layers, isBusy: isOn && !isDone };
}

/** `around` is how far the frame is from the design. */
function toObjects(colors: string[], all: Path[][], around: number | null): DesignObject[] {
  const { x, y, w, h } = bounds(all.flat());
  const frame = (mm: number): Path => ({
    closed: true,
    pts: [
      [x - mm, y - mm],
      [x + w + mm, y - mm],
      [x + w + mm, y + h + mm],
      [x - mm, y + h + mm],
    ],
  });
  return colors.flatMap((fill, i) => {
    if (!all[i]!.length) return [];
    const paths = around === null ? all[i]! : [...all[i]!, frame(around)];
    const box = bounds(paths);
    return {
      // Never the id of an object in the design.
      id: -1 - i,
      // Two colors may have the same name.
      file: `${i + 1} (${t(colorName(fill))})`,
      notes: [],
      paths,
      box,
      width: box.w,
      height: box.h,
      rotate: 0,
      across: 0,
      along: 0,
      fill,
    };
  });
}

/** For drawing: only what stays on the shirt is filled, so not the frame. */
export const withoutFrame = (layer: DesignObject, hasFrame: boolean): DesignObject =>
  hasFrame
    ? {
        ...layer,
        paths: layer.paths.map((p, i, all) => (i === all.length - 1 ? { ...p, closed: false } : p)),
      }
    : layer;

/** As many as wanted, or as many as fit on the sheet, on the least material. `length` is null for a roll. */
export function arrangeLayer(
  layer: DesignObject,
  wanted: number,
  { length, ...room }: Omit<PackOptions, 'copies' | 'fillLength'> & { length: number | null },
): { item: DesignObject; copies: number; length: number } {
  const most =
    length === null ? wanted : (pack([layer], { ...room, copies: 1, fillLength: length })?.copies ?? 1);
  const copies = Math.min(wanted, most);
  // Something too large stays as it is, and is refused where the cut is made.
  const item = pack([layer], { ...room, copies })?.items[0] ?? layer;
  const places = copyPlaces([item], { copies, gap: room.gap, margin: 0 }, room.width);
  return { item, copies, length: Math.max(...places.map(([, y]) => y)) + footprint(item).h };
}
