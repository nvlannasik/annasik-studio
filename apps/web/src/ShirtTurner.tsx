import { type PointerEvent, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { film } from './film';
import { t } from './i18n';
import type { Arts } from './shirt';
import { createShirtScene, onPattern, type ShirtScene } from './shirtScene';
import { type Design, type MockupSpec, sideOf } from './useDesign';

interface ShirtTurnerProps {
  design: Pick<Design, 'mockup' | 'changeMockup'>;
  arts: Arts;
  /** Which side is worked on. It is turned to the front of the screen. */
  isBack: boolean;
  onSide: (isBack: boolean) => void;
  /** To save the picture. */
  canvas: RefObject<HTMLCanvasElement | null>;
  hasWindow: boolean;
  isOversize: boolean;
  /** Makes a film of the shirt that turns, until this says to stop. */
  filming: AbortController | null;
  onFilm: (film: Blob | Error) => void;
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
/** Fits the screen of a phone, and Instagram. */
const FILM = { width: 1080, height: 1350, seconds: 8 };
/** Once around, slower where the front and the back are seen. The end is the beginning, so it can be repeated. */
const filmYaw = (part: number) => 360 * part - (360 / (4 * Math.PI)) * 0.55 * Math.sin(4 * Math.PI * part);
let drags = 0;
const showsBack = (yaw: number) => Math.cos((yaw * Math.PI) / 180) < 0;
function placeOf(mockup: MockupSpec, arts: Arts, side: keyof Arts, isOversize: boolean) {
  const art = arts[side];
  const { x, y, chest } = sideOf(mockup, side === 'back');
  return art && onPattern({ x, y, width: art.width, height: art.height }, chest, isOversize);
}

/** The design on a shirt that can be turned, in its real size. */
export function ShirtTurner(p: ShirtTurnerProps) {
  const { design, arts, isBack, onSide, canvas, hasWindow, isOversize, filming, onError } = p;
  const { mockup, changeMockup } = design;
  const { color } = mockup;
  const [look, setLook] = useState<{ yaw: number; pitch: number }>({ yaw: isBack ? 205 : 25, pitch: 4 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [scene, setScene] = useState<ShirtScene | null>(null);
  const [isOver, setIsOver] = useState(false);
  const drag = useRef<{
    key: string;
    side: keyof Arts;
    x: number;
    y: number;
    from: { x: number; y: number };
  } | null>(null);
  const report = useRef(onError);
  report.current = onError;
  const onFilm = useRef(p.onFilm);
  onFilm.current = p.onFilm;
  const places = useMemo(
    () => ({
      front: placeOf(mockup, arts, 'front', isOversize),
      back: placeOf(mockup, arts, 'back', isOversize),
    }),
    [mockup, arts, isOversize],
  );
  useEffect(() => {
    setLook((look) => (showsBack(look.yaw) === isBack ? look : { yaw: isBack ? 180 : 0, pitch: 0 }));
  }, [isBack]);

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
  useEffect(() => scene?.setPictures(arts), [scene, arts]);
  useEffect(() => {
    if (!scene || filming || !size.w || !size.h) return;
    scene.setFit(isOversize);
    scene.setColor(color);
    scene.setPlaces(places);
    scene.setBackdrop(hasWindow ? 'window' : 'none');
    scene.render(size.w, size.h, look.yaw, look.pitch);
  }, [scene, filming, hasWindow, isOversize, color, places, size, look]);
  useEffect(() => {
    if (!scene || !filming) return;
    // A video has nothing transparent.
    scene.setBackdrop(hasWindow ? 'window' : 'plain');
    const draw = (part: number) => scene.render(FILM.width, FILM.height, filmYaw(part), 0, 1);
    film(canvas.current!, draw, FILM.seconds, filming.signal).then(
      (made) => onFilm.current(made),
      (e) => onFilm.current(e),
    );
    // Leaving this view stops it too.
    return () => filming.abort();
  }, [scene, filming, hasWindow, canvas]);

  /** In mm of the pattern, or null beside the shirt and on its sleeves. */
  const clothAt = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    return scene?.clothAt(
      ((e.clientX - box.x) / box.width) * 2 - 1,
      1 - ((e.clientY - box.y) / box.height) * 2,
    );
  };
  const onPrint = (e: PointerEvent) => {
    const q = clothAt(e);
    const place = q && places[q.side];
    if (!place) return null;
    const [across, down] = [q.x - place.x, q.y - place.y];
    return across >= 0 && across <= place.width && down >= 0 && down <= place.height ? q : null;
  };

  return (
    <>
      <div className="shirt-3d" inert={!!filming}>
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
            drag.current = q && {
              key: `drag print 3d ${++drags}`,
              ...q,
              from: sideOf(mockup, q.side === 'back'),
            };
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
            const q = clothAt(e);
            const [place, art] = [places[d.side], arts[d.side]];
            if (q?.side !== d.side || !place || !art) return;
            const k = art.width / place.width;
            changeMockup(
              { x: Math.round(d.from.x + (q.x - d.x) * k), y: Math.round(d.from.y + (q.y - d.y) * k) },
              d.side === 'back',
              d.key,
            );
          }}
          onLostPointerCapture={() => {
            drag.current = null;
            onSide(showsBack(look.yaw));
          }}
        />
      </div>
      <div className="camera" inert={!!filming}>
        {VIEWS.map(([name, view]) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              setLook(view);
              onSide(showsBack(view.yaw));
            }}
          >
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
