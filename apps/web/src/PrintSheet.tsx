import { MARK_ARM_MM, type Path, type Point, placePaths } from '@jinka/core';
import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { layersOf } from './colors';
import { t } from './i18n';
import { pictureIn } from './pictures';
import type { DesignObject, Face } from './useDesign';
import { boxOf } from './useObjectCanvas';

interface PrintSheetProps {
  /** One list of objects for each page. */
  pages: DesignObject[][];
  /** How far each copy lies from the first. */
  places: Point[];
  mirror: boolean;
  margin: number;
  width: number;
  length: number;
  /** None when the print is not going to be cut. */
  marks: Point[];
  bleed: number;
  /** Another paper than the sheet itself, and how the sheet is moved onto it. */
  paper?: { width: number; height: number; transform: string };
  onDone: () => void;
  /** Drawn over everything, on the sheet. */
  children?: ReactNode;
}

type Picture = NonNullable<ReturnType<typeof pictureIn>>;
type Decodable = SVGImageElement & Partial<Pick<HTMLImageElement, 'decode'>>;

/** Enough for a round edge: between them it is 0.03 mm less than a bleed of 1 mm. */
const BLEED_COPIES = 12;
export const toData = (paths: Path[]) =>
  paths.map(({ pts }) => `M${pts.map((q) => q.join(' ')).join('L')}Z`).join('');

interface ColorsProps
  extends Pick<PrintSheetProps, 'places' | 'mirror' | 'margin' | 'width' | 'length' | 'bleed'> {
  objects: DesignObject[];
  /** Of the pictures in the file. Photos of people differ from card to card. */
  keyOf: (object: DesignObject) => string;
  pictures: ReadonlyMap<string, unknown>;
}

/** Seen from the front, the machine counts from the right front corner, and paper from the left back one. */
const onPaper =
  ({ width, length }: { width: number; length: number }) =>
  ([across, along]: Point): Point => [width - across, length - along];

/** Everything on a page that has a color. */
function Colors(p: ColorsProps) {
  const { objects, places, mirror, margin, width, length, bleed, keyOf, pictures } = p;
  const at = onPaper(p);
  /** The middle of each copy on the paper. */
  const placesOf = (object: DesignObject) => {
    const b = boxOf(object, margin);
    return places.map(([dx, dy]) => at([b.x + b.w / 2 + dx, b.y + b.h / 2 + dy]));
  };
  /**
   * The colors of an SVG cannot be widened, so copies around it stick out on all sides. Where nothing is cut inside,
   * the paper must stay as it was.
   */
  const bleedOf = (object: DesignObject, key: string) => {
    const { svg, printOnly } = object;
    if (!svg?.isColored || printOnly || !pictures.has(key)) return;
    const isWhole = svg.cut === 'outline';
    if (isWhole && svg.distance > 0) return;
    const inside = isWhole && toData(placePaths(object, object.paths, mirror));
    return placesOf(object).map(([x, y], i) => (
      <Fragment key={`${x} ${y}`}>
        {Array.from({ length: BLEED_COPIES }, (_, n) => (2 * Math.PI * n) / BLEED_COPIES).map((a) => (
          <use key={a} href={`#picture-${key}`} x={x + bleed * Math.cos(a)} y={y + bleed * Math.sin(a)} />
        ))}
        {inside && <path transform={toPaper(places[i]!)} d={inside} fill="#fff" />}
      </Fragment>
    ));
  };
  const toPaper = ([dx, dy]: Point) => `translate(${width - margin - dx} ${length - margin - dy}) scale(-1)`;
  /** `isBleed` draws only what goes past the cut lines, below everything, so it never covers another object. */
  const colorsOf = (object: DesignObject, isBleed: boolean) =>
    layersOf(object, mirror)
      .filter(({ isCut }) => isCut || !isBleed)
      .map(({ paths, color, rule }) => {
        const d = toData(paths);
        return places.map(([dx, dy]) => (
          <path
            key={`${object.id} ${color} ${dx} ${dy}`}
            transform={toPaper([dx, dy])}
            d={d}
            fill={color}
            fillRule={rule}
            {...(isBleed && { stroke: color, strokeWidth: 2 * bleed, strokeLinejoin: 'round' as const })}
          />
        ));
      });
  return (
    <>
      {bleed > 0 &&
        objects.map((object) => (
          <Fragment key={object.id}>
            {colorsOf(object, true)}
            {bleedOf(object, keyOf(object))}
          </Fragment>
        ))}
      {objects.map((object) => {
        const key = keyOf(object);
        return (
          <Fragment key={object.id}>
            {colorsOf(object, false)}
            {pictures.has(key) &&
              placesOf(object).map(([x, y]) => (
                <use key={`${x} ${y}`} href={`#picture-${key}`} x={x} y={y} />
              ))}
          </Fragment>
        );
      })}
    </>
  );
}

/** The colors, the images and the marks on a page of real size. Opens the print dialog as soon as the images are loaded. */
export function PrintSheet(p: PrintSheetProps) {
  const { pages, places, mirror, margin, width, length, marks, onDone } = p;
  const paper = p.paper ?? { width, height: length, transform: undefined };
  /** The pages, and the cards on their stickers. Several stickers can have the same card. */
  const [cards] = useState(() => [
    ...new Set([...pages, ...pages.flat().flatMap(({ face }) => (face ? [face.objects] : []))]),
  ]);
  /** Once for all of them, except the photo of a person. */
  const keyIn =
    (objects: DesignObject[]) =>
    ({ id, fromData }: DesignObject) =>
      fromData ? `${id}-${cards.indexOf(objects)}` : String(id);
  const [pictures] = useState(() => {
    const found = new Map<
      string,
      { object: DesignObject; url: string } & Omit<Picture, 'canvas' | 'toUrl'>
    >();
    for (const objects of cards)
      for (const object of objects) {
        const key = keyIn(objects)(object);
        // A sticker is drawn from what is on its card, so it stays sharp.
        const picture = object.face || found.has(key) ? undefined : pictureIn(object);
        if (picture) found.set(key, { object, ...picture, url: picture.toUrl() });
      }
    return found;
  });
  const sheet = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const controller = new AbortController();
    window.addEventListener('afterprint', () => done.current(), { signal: controller.signal });
    const images = [...sheet.current!.querySelectorAll<Decodable>('image')];
    Promise.all(images.map((image) => image.decode?.())).then(
      () => !controller.signal.aborted && window.print(),
      () => done.current(),
    );
    return () => controller.abort();
  }, []);

  const at = onPaper(p);
  /** Its place and turn are those of the cut line, which has the size of its box. */
  const sticker = (object: DesignObject, { objects, page, clip }: Face) => {
    const { x, y, w, h } = boxOf(object, margin);
    const { box, rotate } = object;
    const id = `sticker-${object.id}`;
    return places.map(([dx, dy]) => (
      <g
        key={`${id} ${dx} ${dy}`}
        className="sticker"
        transform={`translate(${at([x + w / 2 + dx, y + h / 2 + dy]).join(' ')}) rotate(${rotate}) translate(${-box.w / 2} ${-box.h / 2})`}
      >
        <clipPath id={id}>
          <path d={toData(clip)} />
        </clipPath>
        <g clipPath={`url(#${id})`}>
          <g transform={`translate(${page.x} ${page.y})`}>
            <Colors
              objects={objects}
              places={[[0, 0]]}
              mirror={false}
              margin={0}
              width={page.w}
              length={page.h}
              bleed={0}
              keyOf={keyIn(objects)}
              pictures={pictures}
            />
          </g>
        </g>
      </g>
    ));
  };
  return createPortal(
    <div className="print-sheet" ref={sheet}>
      <style>{`@page { size: ${paper.width}mm ${paper.height}mm; margin: 0; }`}</style>
      {pages.map((objects, page) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the pages never change.
        <div key={page} className="page">
          <svg
            role="img"
            aria-label={pages.length > 1 ? `${t('Lembar cetak')} ${page + 1}` : t('Lembar cetak')}
            width={`${paper.width}mm`}
            height={`${paper.height}mm`}
            viewBox={`0 0 ${paper.width} ${paper.height}`}
          >
            <g transform={paper.transform}>
              {page === 0 && (
                <defs>
                  {[...pictures].map(([key, { object, place, clip, url }]) => {
                    const { box, rotate, width: w, height: h } = object;
                    return (
                      <g
                        key={key}
                        id={`picture-${key}`}
                        transform={`rotate(${rotate}) scale(${((mirror ? -1 : 1) * w) / box.w} ${h / box.h}) translate(${-box.x - box.w / 2} ${-box.y - box.h / 2})`}
                      >
                        {clip && (
                          <clipPath id={`clip-${key}`}>
                            <path d={toData(clip)} />
                          </clipPath>
                        )}
                        <image
                          href={url}
                          {...(clip && { clipPath: `url(#clip-${key})` })}
                          x={place.x}
                          y={place.y}
                          width={place.w}
                          height={place.h}
                          preserveAspectRatio="none"
                        />
                      </g>
                    );
                  })}
                </defs>
              )}
              <Colors {...p} objects={objects} keyOf={keyIn(objects)} pictures={pictures} />
              {objects.map((object) => object.face && sticker(object, object.face))}
              {marks.map((mark) => {
                const [x, y] = at(mark);
                return (
                  <path
                    key={`${x} ${y}`}
                    className="mark"
                    d={`M${x - MARK_ARM_MM} ${y}h${2 * MARK_ARM_MM}M${x} ${y - MARK_ARM_MM}v${2 * MARK_ARM_MM}`}
                    stroke="#000"
                    strokeWidth={0.2}
                  />
                );
              })}
              {p.children}
            </g>
          </svg>
        </div>
      ))}
    </div>,
    document.body,
  );
}
