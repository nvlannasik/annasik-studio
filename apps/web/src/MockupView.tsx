import { type PointerEvent, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { t } from './i18n';
import { type Art, drawPrint, drawShirt, normalOf, placeOnShirt, scaleArt, useShirt } from './shirt';
import type { ShirtPhoto, ShirtSide } from './useDesign';

interface MockupViewProps {
  side: ShirtSide;
  isBack: boolean;
  isOversize: boolean;
  onChange: (to: Partial<ShirtSide>, key?: string) => void;
  art: Art | null;
  /** Shows where the shirt is in the photo. */
  isMeasuring: boolean;
  /** To save the picture. */
  canvas: RefObject<HTMLCanvasElement | null>;
  onError: (e: unknown) => void;
}
type Line = keyof Omit<ShirtPhoto, 'data'>;

const round = (mm: number) => Math.round(mm);
/** Closest that the sides of a shirt may be, as a part of the photo. */
const LEAST = 0.05;
let drags = 0;

/** The design on a shirt, in its real size. */
export function MockupView({
  side,
  isBack,
  isOversize,
  onChange,
  art,
  isMeasuring,
  canvas,
  onError,
}: MockupViewProps) {
  const { photo, chest, x, y } = side;
  const color = photo ? null : side.color;
  const loaded = useShirt(photo, isBack, isOversize, onError);
  // The photo that is on the screen while the next one is loading has other lines.
  const shirt = useMemo(
    () => (loaded && photo && !loaded.backdrop ? { ...loaded, ...linesOf(photo) } : loaded),
    [loaded, photo],
  );
  const normal = useMemo(() => (shirt ? normalOf(shirt) : 1), [shirt]);
  const bare = useMemo(() => (shirt ? drawShirt(shirt, normal, color) : null), [shirt, normal, color]);
  const size = shirt?.cloth.pixels ?? { width: 1, height: 1 };
  const place = shirt && art && placeOnShirt({ chest, x, y }, shirt, size, art);
  const scale = place?.scale;
  const print = useMemo(() => (art && scale ? scaleArt(art, scale) : null), [art, scale]);
  const [atX, atY] = [place?.x ?? 0, place?.y ?? 0];
  const isClear = art?.isClear ?? false;

  useEffect(() => {
    const g = canvas.current?.getContext('2d');
    if (!g || !shirt || !bare) return;
    const { width, height } = shirt.cloth.pixels;
    // Setting the size clears it, and is slow when nothing changed.
    if (g.canvas.width !== width || g.canvas.height !== height) Object.assign(g.canvas, { width, height });
    g.drawImage(bare, 0, 0);
    if (print) drawPrint(g, shirt, normal, print, [atX, atY], isClear);
  }, [canvas, shirt, normal, bare, print, atX, atY, isClear]);

  const drag = useRef<{ key: string; x: number; y: number; from: { x: number; y: number } } | null>(null);
  const [isOver, setIsOver] = useState(false);
  /** In pixels of the photo. */
  const pointAt = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    const k = size.width / box.width;
    return { x: (e.clientX - box.x) * k, y: (e.clientY - box.y) * k };
  };
  const isOnPrint = (q: { x: number; y: number }) =>
    !!place && q.x >= place.x && q.x <= place.x + place.w && q.y >= place.y && q.y <= place.y + place.h;

  function moveLine(line: Line, e: PointerEvent, key: string) {
    if (!photo) return;
    const q = pointAt(e);
    const [across, down] = [q.x / size.width, q.y / size.height].map((n) => Math.min(1, Math.max(0, n))) as [
      number,
      number,
    ];
    const to = {
      left: Math.min(across, photo.right - LEAST),
      right: Math.max(across, photo.left + LEAST),
      collar: down,
    }[line];
    onChange({ photo: { ...photo, [line]: Math.min(1, Math.max(0, to)) } }, key);
  }

  return (
    <div className="mockup">
      <div
        style={{
          aspectRatio: `${size.width} / ${size.height}`,
          ['--ratio' as string]: size.width / size.height,
        }}
      >
        <canvas
          ref={canvas}
          aria-label={t('Desain di kaos')}
          role="img"
          data-ready={!!shirt}
          data-over={isOver}
          onPointerDown={(e) => {
            const q = pointAt(e);
            if (e.button || !isOnPrint(q)) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { key: `drag print ${++drags}`, ...q, from: { x, y } };
          }}
          onPointerMove={(e) => {
            const q = pointAt(e);
            const { current: d } = drag;
            if (!d) return setIsOver(isOnPrint(q));
            if (scale)
              onChange(
                { x: round(d.from.x + (q.x - d.x) / scale), y: round(d.from.y + (q.y - d.y) / scale) },
                d.key,
              );
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        />
        {photo &&
          shirt &&
          isMeasuring &&
          (['left', 'right', 'collar'] as const).map((line) => (
            <div
              key={line}
              className="measure"
              data-line={line}
              style={{ [line === 'collar' ? 'top' : 'left']: `${photo[line] * 100}%` }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                e.currentTarget.dataset.key = `drag ${line} ${++drags}`;
              }}
              onPointerMove={(e) => {
                const { key } = e.currentTarget.dataset;
                if (key) moveLine(line, e, key);
              }}
              onLostPointerCapture={(e) => {
                delete e.currentTarget.dataset.key;
              }}
            >
              <span>
                {line === 'left' ? t('Sisi kiri') : line === 'right' ? t('Sisi kanan') : t('Bawah kerah')}
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}

const linesOf = ({ left, right, collar }: ShirtPhoto) => ({ left, right, collar });
