import { type PointerEvent, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { t } from './i18n';
import type { Art } from './shirt';
import { createShirtScene, onPattern, type ShirtScene } from './shirtScene';
import type { Design } from './useDesign';

interface ShirtTurnerProps {
  design: Pick<Design, 'mockup' | 'changeMockup'>;
  art: Art | null;
  /** To save the picture. */
  canvas: RefObject<HTMLCanvasElement | null>;
  /** This browser cannot show it. */
  onError: (e: unknown) => void;
}
const VIEWS = [
  ['Dari depan', { yaw: 0, pitch: 0 }],
  ['Menyamping', { yaw: 35, pitch: 4 }],
  ['Dari belakang', { yaw: 180, pitch: 0 }],
] as const;
const DEGREES_PER_PIXEL = 0.5;
const MOST_PITCH = 35;
let drags = 0;

/** The design on a shirt that can be turned, in its real size. */
export function ShirtTurner({ design, art, canvas, onError }: ShirtTurnerProps) {
  const { mockup, changeMockup } = design;
  const { color, chest, x, y } = mockup;
  const [look, setLook] = useState<{ yaw: number; pitch: number }>({ yaw: 25, pitch: 4 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [scene, setScene] = useState<ShirtScene | null>(null);
  const [isOver, setIsOver] = useState(false);
  const drag = useRef<{ key: string; x: number; y: number; from: { x: number; y: number } } | null>(null);
  const report = useRef(onError);
  report.current = onError;
  const place = useMemo(
    () => (art ? onPattern({ x, y, width: art.width, height: art.height }, chest) : null),
    [art, chest, x, y],
  );

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry!.contentRect;
      setSize({ w, h });
    });
    observer.observe(canvas.current!);
    return () => observer.disconnect();
  }, [canvas]);
  useEffect(() => {
    let isGone = false;
    let made: ShirtScene | undefined;
    createShirtScene(canvas.current!).then(
      (loaded) => {
        if (isGone) return loaded.dispose();
        made = loaded;
        setScene(loaded);
      },
      () => {
        if (!isGone)
          report.current(new Error(t('Kaos 3D tidak bisa ditampilkan karena WebGL mati di browser ini.')));
      },
    );
    return () => {
      isGone = true;
      made?.dispose();
    };
  }, [canvas]);
  useEffect(() => scene?.setPicture(art), [scene, art]);
  useEffect(() => {
    if (!scene || !size.w || !size.h) return;
    scene.setColor(color);
    scene.setPlace(place);
    scene.render(size.w, size.h, look.yaw, look.pitch);
  }, [scene, color, place, size, look]);

  /** In mm of the pattern, or null beside the front of the shirt. */
  const frontAt = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    return scene?.frontAt(
      ((e.clientX - box.x) / box.width) * 2 - 1,
      1 - ((e.clientY - box.y) / box.height) * 2,
    );
  };
  const onPrint = (e: PointerEvent) => {
    const q = frontAt(e);
    if (!q || !place) return null;
    const [across, down] = [q.x - place.x, q.y - place.y];
    return across >= 0 && across <= place.width && down >= 0 && down <= place.height ? q : null;
  };

  return (
    <>
      <div className="shirt-3d">
        <canvas
          ref={canvas}
          role="img"
          aria-label={t('Desain di kaos')}
          data-ready={!!scene}
          data-over={isOver}
          onPointerDown={(e) => {
            if (e.button) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const q = onPrint(e);
            drag.current = q && { key: `drag print 3d ${++drags}`, ...q, from: { x, y } };
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return setIsOver(!!onPrint(e));
            const { current: d } = drag;
            if (!d) {
              const { movementX, movementY } = e;
              return setLook(({ yaw, pitch }) => ({
                yaw: yaw + movementX * DEGREES_PER_PIXEL,
                pitch: Math.max(-MOST_PITCH, Math.min(MOST_PITCH, pitch + movementY * DEGREES_PER_PIXEL)),
              }));
            }
            const q = frontAt(e);
            if (!q || !place || !art) return;
            const k = art.width / place.width;
            changeMockup(
              { x: Math.round(d.from.x + (q.x - d.x) * k), y: Math.round(d.from.y + (q.y - d.y) * k) },
              d.key,
            );
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        />
      </div>
      <div className="camera">
        {VIEWS.map(([name, view]) => (
          <button key={name} type="button" onClick={() => setLook(view)}>
            {t(name)}
          </button>
        ))}
        <p className="hint">
          {t(
            'Tarik kaosnya untuk memutar, atau tarik desainnya untuk memindahkan. Potongan kaos ini contoh, jadi bisa berbeda dari kaosmu.',
          )}{' '}
          Model: Tabbuso, CC BY 4.0.
        </p>
      </div>
    </>
  );
}
