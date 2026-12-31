import { MARK_ARM_MM, type Path, type Point, placePaths } from '@jinka/core';
import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { layersOf } from './colors';
import { t } from './i18n';
import { pictureIn } from './pictures';
import type { DesignObject } from './useDesign';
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
const keyOf = ({ id, fromData }: DesignObject, page: number) => (fromData ? `${id}-${page}` : String(id));
type Decodable = SVGImageElement & Partial<Pick<HTMLImageElement, 'decode'>>;

/** Enough for a round edge: between them it is 0.03 mm less than a bleed of 1 mm. */
const BLEED_COPIES = 12;
const toData = (paths: Path[]) =>
  paths.map(({ pts }) => `M${pts.map((q) => q.join(' ')).join('L')}Z`).join('');

/** The colors, the images and the marks on a page of real size. Opens the print dialog as soon as the images are loaded. */
export function PrintSheet(p: PrintSheetProps) {
  const { pages, places, mirror, margin, width, length, marks, bleed, onDone } = p;
  const paper = p.paper ?? { width, height: length, transform: undefined };
  /** Once for all pages, except the photo of a person. */
  const [pictures] = useState(() => {
    const found = new Map<
      string,
      { object: DesignObject; url: string } & Omit<Picture, 'canvas' | 'toUrl'>
    >();
    pages.forEach((objects, page) => {
      for (const object of objects) {
        const key = keyOf(object, page);
        const picture = found.has(key) ? undefined : pictureIn(object);
        if (picture) found.set(key, { object, ...picture, url: picture.toUrl() });
      }
    });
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

  // Seen from the front, the machine counts from the right front corner, and paper from the left back one.
  const at = ([across, along]: Point): Point => [width - across, length - along];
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
              {bleed > 0 &&
                objects.map((object) => (
                  <Fragment key={object.id}>
                    {colorsOf(object, true)}
                    {bleedOf(object, keyOf(object, page))}
                  </Fragment>
                ))}
              {objects.map((object) => {
                const key = keyOf(object, page);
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
