import { type Cloth, clothOf, dye, lightIn, type Pixels, type Point, printOn, visibleBox } from '@jinka/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fromBase64 } from './base64';
import { t } from './i18n';
import { type ColorLayers, drawDesign, useSame } from './layers';
import { FIT, loosen, tighten, WIDER } from './oversize';
import backdropUrl from './shirt/backdrop.webp';
import backdropBackUrl from './shirt/backdrop-back.webp';
import shirtUrl from './shirt/t-shirt.webp';
import shirtBackUrl from './shirt/t-shirt-back.webp';
import type { Design, ShirtPhoto, ShirtSide } from './useDesign';

/** The design on the shirt, upright and not mirrored. */
export interface Art {
  picture: OffscreenCanvas;
  /** In mm. */
  width: number;
  height: number;
  /** The shirt shows through it, so white is the color of the shirt. */
  isClear: boolean;
}
/** Of each side of the shirt. null where there is nothing in color. */
export interface Arts {
  front: Art | null;
  back: Art | null;
}
export interface Shirt extends Omit<ShirtPhoto, 'data'> {
  cloth: Cloth;
  /** What is behind the shirt. Only when the shirt can have any color. */
  backdrop: ImageBitmap | null;
}

/** Longest side of a photo of one's own. */
const PHOTO_PIXELS = 1800;
/**
 * Of the shirt that comes with the app: the front and the back of the 3D model, made gray. A shirt that is worn bends away at the
 * sides, so these are where they would be if it lay flat. A print then has the same size as in 3D.
 */
const BUILT_IN = {
  front: { urls: [shirtUrl, backdropUrl], lines: { left: 0.1388, right: 0.8461, collar: 0.153 } },
  back: { urls: [shirtBackUrl, backdropBackUrl], lines: { left: 0.1479, right: 0.8551, collar: 0.0836 } },
};
/** Of the model in those pictures, in mm: how wide it is lying flat, and how high the front of the collar is. */
const MODEL = { chest: 492, collar: 243 };
/** Pixels between the places that are calculated. What is in between follows. */
const GRID = 8;
/** A guess, until the lines are put in place. */
const FIRST_GUESS = { left: 0.25, right: 0.75, collar: 0.2 };
const DELAY_MS = 200;

const canvasOf = (width: number, height: number) => {
  const canvas = new OffscreenCanvas(width, height);
  return { canvas, g: canvas.getContext('2d', { willReadFrequently: true })! };
};
const imageOf = ({ data, width, height }: Pixels) =>
  new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height);

async function bitmapFrom(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return createImageBitmap(image);
}
function clothFrom(bitmap: ImageBitmap) {
  const { g } = canvasOf(bitmap.width, bitmap.height);
  g.drawImage(bitmap, 0, 0);
  return clothOf(g.getImageData(0, 0, bitmap.width, bitmap.height));
}

/** Where the model is in a picture of this size. The back is seen from as far away, and in the same place. */
function modelIn(width: number, height: number) {
  const { left, right, collar } = BUILT_IN.front.lines;
  /** Pixels per mm. */
  const scale = ((right - left) * width) / MODEL.chest;
  /** Of what is at 0. */
  const zero = collar * height + MODEL.collar * scale;
  return { scale, zero, middle: width / 2 };
}

/** The picture of the slim shirt, or of what is behind it, as it is with an oversize one. */
function loosenPicture(bitmap: ImageBitmap): Promise<ImageBitmap> {
  const { width, height } = bitmap;
  const { scale, zero, middle } = modelIn(width, height);
  const columns = Math.ceil(width / GRID) + 1;
  const rows = Math.ceil(height / GRID) + 1;
  const from = new Float32Array(columns * rows * 2);
  for (let i = 0; i < columns * rows; i++) {
    const x = ((i % columns) * GRID - middle) / scale / FIT.scale;
    const y = (zero - Math.floor(i / columns) * GRID) / scale / FIT.scale - FIT.up;
    const [sx, sy] = tighten([x, y]);
    from.set([sx * scale + middle, zero - sy * scale], i * 2);
  }

  /** Beyond its edge, the last bit of the picture goes on the other way around, so there are no stripes. */
  const inside = (n: number, size: number) =>
    Math.min(size - 1.001, n < 0 ? n * -0.3 : n > size ? size - (n - size) * 0.3 : n);
  const { g } = canvasOf(width, height);
  g.drawImage(bitmap, 0, 0);
  const source = g.getImageData(0, 0, width, height).data;
  const made = new ImageData(width, height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [column, row] = [Math.floor(x / GRID), Math.floor(y / GRID)];
      const [u, v] = [x / GRID - column, y / GRID - row];
      const above = (row * columns + column) * 2;
      const below = above + columns * 2;
      const between = (axis: number) =>
        (from[above + axis]! * (1 - u) + from[above + 2 + axis]! * u) * (1 - v) +
        (from[below + axis]! * (1 - u) + from[below + 2 + axis]! * u) * v;
      const sx = inside(between(0), width);
      const sy = inside(between(1), height);
      const [px, py] = [Math.floor(sx), Math.floor(sy)];
      const [r, d] = [sx - px, sy - py];
      let [red, green, blue, cover] = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) {
        const p = ((py + (i >> 1)) * width + px + (i & 1)) * 4;
        // What is transparent has no color that counts.
        const share = (i & 1 ? r : 1 - r) * (i >> 1 ? d : 1 - d) * source[p + 3]!;
        red += source[p]! * share;
        green += source[p + 1]! * share;
        blue += source[p + 2]! * share;
        cover += share;
      }
      const to = (y * width + x) * 4;
      made.data[to] = red / (cover || 1);
      made.data[to + 1] = green / (cover || 1);
      made.data[to + 2] = blue / (cover || 1);
      made.data[to + 3] = cover;
    }
  return createImageBitmap(made);
}

const builtIn: Record<string, Promise<Shirt>> = {};
async function loadBuiltIn(side: keyof Arts, isOversize: boolean): Promise<Shirt> {
  const { urls, lines } = BUILT_IN[side];
  const slim = await Promise.all(urls.map(bitmapFrom));
  if (!isOversize) return { ...lines, cloth: clothFrom(slim[0]!), backdrop: slim[1]! };
  const [shirt, backdrop] = await Promise.all(slim.map(loosenPicture));
  const { width, height } = shirt!;
  const { scale, zero } = modelIn(width, height);
  const middle = ((lines.left + lines.right) / 2 - 0.5) * FIT.scale + 0.5;
  const half = ((lines.right - lines.left) / 2) * WIDER * FIT.scale;
  const [, collar] = loosen([0, (zero - lines.collar * height) / scale]);
  return {
    left: middle - half,
    right: middle + half,
    collar: (zero - (collar + FIT.up) * FIT.scale * scale) / height,
    cloth: clothFrom(shirt!),
    backdrop: backdrop!,
  };
}
const cloths = new WeakMap<Uint8Array, Promise<Cloth>>();
function loadShirt(photo: ShirtPhoto | undefined, isBack: boolean, isOversize: boolean): Promise<Shirt> {
  if (!photo) {
    const side = isBack ? 'back' : 'front';
    const key = `${side} ${isOversize}`;
    builtIn[key] ??= loadBuiltIn(side, isOversize);
    return builtIn[key];
  }
  const { data, ...place } = photo;
  const known =
    cloths.get(data) ??
    createImageBitmap(new Blob([new Uint8Array(data)])).then(clothFrom, () => {
      throw new Error(t('Gambar ini tidak bisa dibaca. Pakai PNG, JPG, atau WebP.'));
    });
  cloths.set(data, known);
  return known.then((cloth) => ({ ...place, cloth, backdrop: null }));
}

/** Made smaller, which also leaves out where and when the photo was taken. */
export async function readShirtPhoto(file: Blob): Promise<ShirtPhoto> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(t('Gambar ini tidak bisa dibaca. Pakai PNG, JPG, atau WebP.'));
  });
  const k = Math.min(1, PHOTO_PIXELS / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k));
  canvas.height = Math.max(1, Math.round(bitmap.height * k));
  const g = canvas.getContext('2d')!;
  // A JPG has no transparent parts.
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { data: jpgOf(canvas), ...FIRST_GUESS };
}
/** Not `toBlob`, for the same reason as in `pictures.ts`. */
export function jpgOf(picture: HTMLCanvasElement): Uint8Array {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: picture.width, height: picture.height });
  const g = canvas.getContext('2d')!;
  // The 3D shirt has nothing behind it. This is what is there on the screen.
  g.fillStyle = '#e8e9ee';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(picture, 0, 0);
  return fromBase64(canvas.toDataURL('image/jpeg', 0.92).split(',')[1]!);
}

const rgbOf = (color: string) =>
  [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16)) as [number, number, number];
/** From 0 for black to 1 for white. */
export const lightnessOf = (color: string) => {
  const [r, g, b] = rgbOf(color);
  return (0.3 * r + 0.59 * g + 0.11 * b) / 255;
};

/** `scale` is the size of a pixel in mm. Without the empty space around it, or its size and place would be wrong. */
function artFrom(image: ImageData, scale: number, isClear = false): Art | null {
  const box = visibleBox(image);
  if (!box) return null;
  const { canvas, g } = canvasOf(box.w, box.h);
  g.putImageData(image, -box.x, -box.y);
  return { picture: canvas, width: box.w * scale, height: box.h * scale, isClear };
}

/** The colors that are cut, on one side. The others are left out, so the shirt shows there. */
function artOfLayers(
  { palette, labels, width, height, scale, onBack }: NonNullable<ColorLayers['picture']>,
  skipped: string[],
  isBack: boolean,
): Art | null {
  if (isBack && !onBack) return null;
  const image = new ImageData(width, height);
  const colors = palette.map((color) => (skipped.includes(color) ? null : rgbOf(color)));
  labels.forEach((label, i) => {
    const color = label && (onBack?.[i] === 1) === isBack ? colors[label - 1] : null;
    if (color) image.data.set([...color, 255], i * 4);
  });
  return artFrom(image, scale);
}

const NO_ARTS: Arts = { front: null, back: null };
/** `split` is null when the design is not split into colors. The last known one is shown while it changes. */
export function useArts(
  { shown, mirror, layers: { skipped } }: Pick<Design, 'shown' | 'mirror' | 'layers'>,
  isOn: boolean,
  split: ColorLayers['picture'] | undefined,
  isClear: boolean,
  onError: (e: unknown) => void,
): Arts {
  const report = useRef(onError);
  report.current = onError;
  const isSplit = split !== undefined;
  const [drawn, setDrawn] = useState<Arts>(NO_ARTS);
  // Moving the print does not change them, and must not draw them again.
  const objects = useSame(shown);
  useEffect(() => {
    if (!isOn || isSplit) return;
    let isGone = false;
    const timer = setTimeout(async () => {
      try {
        // Each by itself, so both can be as sharp as possible.
        const [front, back] = await Promise.all(
          [false, true].map(async (isBack) => {
            const design = await drawDesign(
              objects.filter((o) => (o.onBack === true) === isBack),
              mirror,
            );
            return design && artFrom(design.pixels, design.scale, isClear);
          }),
        );
        if (!isGone) setDrawn({ front: front!, back: back! });
      } catch (e) {
        if (!isGone) report.current(e);
      }
    }, DELAY_MS);
    return () => {
      isGone = true;
      clearTimeout(timer);
    };
  }, [isOn, isSplit, objects, mirror, isClear]);
  const layered = useMemo(
    () =>
      isOn && split
        ? { front: artOfLayers(split, skipped, false), back: artOfLayers(split, skipped, true) }
        : NO_ARTS,
    [isOn, split, skipped],
  );
  return isSplit ? layered : drawn;
}

/** Where a print of this size goes on a photo of this size, in pixels. */
export function placeOnShirt(
  { chest, x, y }: Pick<ShirtSide, 'chest' | 'x' | 'y'>,
  { left, right, collar }: Omit<ShirtPhoto, 'data'>,
  photo: { width: number; height: number },
  art: { width: number; height: number },
) {
  /** Pixels per mm. */
  const scale = ((right - left) * photo.width) / chest;
  const middle = ((left + right) / 2) * photo.width + x * scale;
  return {
    scale,
    x: middle - (art.width * scale) / 2,
    y: collar * photo.height + y * scale,
    w: art.width * scale,
    h: art.height * scale,
  };
}

export function useShirt(
  photo: ShirtPhoto | undefined,
  isBack: boolean,
  isOversize: boolean,
  onError: (e: unknown) => void,
): Shirt | null {
  const report = useRef(onError);
  report.current = onError;
  const [shirt, setShirt] = useState<Shirt | null>(null);
  useEffect(() => {
    let isGone = false;
    loadShirt(photo, isBack, isOversize).then(
      (loaded) => {
        if (!isGone) setShirt(loaded);
      },
      (e) => {
        if (!isGone) report.current(e);
      },
    );
    return () => {
      isGone = true;
    };
  }, [photo, isBack, isOversize]);
  return shirt;
}

/** The lightness of the cloth where prints go, without folds. */
export function normalOf({ cloth, left, right, collar }: Shirt): number {
  const { width, height } = cloth.pixels;
  const size = (right - left) * width;
  return lightIn(cloth, { x: left * width, y: collar * height, w: size, h: size });
}

/** The shirt without a print. `color` is null to leave it as it is in the photo. */
export function drawShirt({ cloth, backdrop }: Shirt, normal: number, color: string | null): OffscreenCanvas {
  const { width, height } = cloth.pixels;
  const shirt = canvasOf(width, height);
  shirt.g.putImageData(imageOf(color ? dye(cloth, normal, rgbOf(color)) : cloth.pixels), 0, 0);
  if (!backdrop) return shirt.canvas;
  const { canvas, g } = canvasOf(width, height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(backdrop, 0, 0, width, height);
  g.drawImage(shirt.canvas, 0, 0);
  return canvas;
}

/** The design in the size it has in the photo. */
export function scaleArt(art: Art, scale: number): ImageData {
  const [w, h] = [art.width * scale, art.height * scale].map((n) => Math.max(1, Math.round(n))) as [
    number,
    number,
  ];
  const { g } = canvasOf(w, h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(art.picture, 0, 0, w, h);
  return g.getImageData(0, 0, w, h);
}

export function drawPrint(
  g: CanvasRenderingContext2D,
  { cloth }: Shirt,
  normal: number,
  art: ImageData,
  at: Point,
  isClear: boolean,
) {
  const print = printOn(cloth, normal, art, at, isClear);
  const { canvas, g: own } = canvasOf(print.pixels.width, print.pixels.height);
  own.putImageData(imageOf(print.pixels), 0, 0);
  g.globalCompositeOperation = isClear ? 'multiply' : 'source-over';
  g.drawImage(canvas, ...print.at);
  g.globalCompositeOperation = 'source-over';
}
