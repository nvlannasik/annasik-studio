import { type RefObject, useEffect, useRef, useState } from 'react';
import { t } from './i18n';
import type { Cover, Shirt } from './shirt';
import { createShirtScene, type ShirtScene } from './shirtScene';

interface ShirtTurnerProps {
  shirt: Shirt;
  cover: Cover;
  canvas: RefObject<HTMLCanvasElement | null>;
  onError: (e: unknown) => void;
}
const VIEWS = [
  ['Dari depan', 0],
  ['Menyamping', 35],
  ['Dari belakang', 180],
] as const;
const DEGREES_PER_PIXEL = 0.5;
const MOST_PITCH = 30;

/** The shirt as a body that can be turned. Its shape follows from the outline in the photo. */
export function ShirtTurner({ shirt, cover, canvas, onError }: ShirtTurnerProps) {
  const [look, setLook] = useState({ yaw: 25, pitch: 4 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [scene, setScene] = useState<ShirtScene | null>(null);
  const report = useRef(onError);
  report.current = onError;

  useEffect(() => {
    const element = canvas.current!;
    const observer = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry!.contentRect;
      setSize({ w, h });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [canvas]);
  useEffect(() => {
    let made: ShirtScene | undefined;
    try {
      made = createShirtScene(canvas.current!, shirt);
      setScene(made);
    } catch {
      report.current(new Error(t('Kaos 3D tidak bisa ditampilkan karena WebGL mati di browser ini.')));
    }
    return () => made?.dispose();
  }, [canvas, shirt]);
  useEffect(() => scene?.setCloth(cover.cloth), [scene, cover.cloth]);
  useEffect(() => scene?.setFront(cover.front), [scene, cover.front]);
  // Also after another cover.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `cover` is a reason to draw again.
  useEffect(() => {
    if (size.w && size.h) scene?.render(size.w, size.h, look.yaw, look.pitch);
  }, [scene, cover, size, look]);

  return (
    <>
      <div className="shirt-3d">
        <canvas
          ref={canvas}
          role="img"
          aria-label={t('Desain di kaos')}
          data-ready={!!scene}
          onPointerDown={(e) => {
            if (!e.button) e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const { movementX, movementY } = e;
            setLook(({ yaw, pitch }) => ({
              yaw: yaw + movementX * DEGREES_PER_PIXEL,
              pitch: Math.max(-MOST_PITCH, Math.min(MOST_PITCH, pitch + movementY * DEGREES_PER_PIXEL)),
            }));
          }}
        />
      </div>
      <div className="camera">
        {VIEWS.map(([name, yaw]) => (
          <button key={name} type="button" onClick={() => setLook({ yaw, pitch: yaw === 35 ? 4 : 0 })}>
            {t(name)}
          </button>
        ))}
        <p className="hint">
          {t(
            'Tarik untuk memutar. Bentuk 3D-nya perkiraan dari satu foto tampak depan, dan sisi belakangnya bukan foto asli.',
          )}
        </p>
      </div>
    </>
  );
}
