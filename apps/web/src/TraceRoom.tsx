import {
  type ColorShape,
  isUsable,
  joinColors,
  type LabelShape,
  MAX_LAYERS,
  type Pixels,
  type Separation,
  toPathData,
} from '@jinka/core';
import { ArrowLeft, ArrowRight, Check, Redo2, Undo2, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { fromBase64 } from './base64';
import { colorName } from './colors';
import { FrameEditor } from './FrameEditor';
import { CheckField, LengthField, NumberField, RangeField } from './fields';
import { commit, type History, redo, start, undo } from './history';
import { IconButton, shortcut } from './IconButton';
import { Info } from './Info';
import { t } from './i18n';
import { inWorker } from './layers';
import { openPhoto, urlOf } from './pictures';
import type { LengthUnit } from './settings';
import {
  choose,
  type Drawing,
  edgeOf,
  firstSpec,
  heightOf,
  pixelsOf,
  ratioOf,
  SMOOTHNESS,
  speckOf,
  type TraceSpec,
  toImageData,
  wholeFrame,
} from './traced';

interface TraceRoomProps {
  /** An image file. */
  data: Uint8Array;
  unit: LengthUnit;
  onCancel: () => void;
  onDone: (drawing: Drawing) => void;
  onError: (e: unknown) => void;
}

/** Moving a slider should not start it over and over. */
const DELAY_MS = 150;

/** What was worked out for `wanted`. Until that is there, `last` is what was there before. */
function useResult<W, R>(wanted: W | null, work: (wanted: W) => Promise<R>, onError: (e: unknown) => void) {
  const [done, setDone] = useState<{ of: W; result: R | null } | null>(null);
  const now = useRef({ work, onError });
  now.current = { work, onError };
  useEffect(() => {
    if (!wanted) return;
    let isGone = false;
    const timer = setTimeout(async () => {
      let result: R | null = null;
      try {
        result = await now.current.work(wanted);
      } catch (e) {
        if (!isGone) now.current.onError(e);
      }
      if (!isGone) setDone({ of: wanted, result });
    }, DELAY_MS);
    return () => {
      isGone = true;
      clearTimeout(timer);
    };
  }, [wanted]);
  const isReady = done !== null && done.of === wanted;
  return { last: done?.result ?? null, result: isReady ? done.result : null, isBusy: !!wanted && !isReady };
}

function toCanvas(pixels: Pixels): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [pixels.width, pixels.height];
  canvas.getContext('2d')!.putImageData(toImageData(pixels), 0, 0);
  return canvas;
}

/** Everything about turning a photo into colored shapes. Nothing is in the design until it is done. */
export function TraceRoom({ data, unit, onCancel, onDone, onError }: TraceRoomProps) {
  const [photo, setPhoto] = useState<ImageData | null>(null);
  const [history, setHistory] = useState<History<TraceSpec> | null>(null);
  const [isColoring, setIsColoring] = useState(false);
  /** How much of the photo lies over the shapes. */
  const [veil, setVeil] = useState(0);
  const now = useRef({ onCancel, onError });
  now.current = { onCancel, onError };
  useEffect(() => {
    openPhoto(data).then(
      (pixels) => {
        setPhoto(pixels);
        setHistory(start(firstSpec(pixels.width, pixels.height)));
      },
      (e) => {
        now.current.onCancel();
        now.current.onError(e);
      },
    );
  }, [data]);

  const spec = history?.present;
  const change = (to: Partial<TraceSpec>, key = String(Object.keys(to))) => {
    const at = Date.now();
    setHistory((h) => h && commit(h, { ...h.present, ...to }, key, at));
  };
  const step = (update: typeof undo<TraceSpec>) => setHistory((h) => h && update(h));

  const photoUrl = useMemo(() => photo && urlOf(toCanvas(photo), 'image/webp'), [photo]);

  // One after the other, so a new number of colors does not make the photo flat again.
  const { frame, isEven, count, smoothness } = spec ?? {};
  const [w, h] = spec ? pixelsOf(spec) : [0, 0];
  const isFrameFine = frame !== undefined && isUsable(frame);
  const flatWanted = useMemo(
    () => (isColoring && photo && frame && isFrameFine ? { photo, frame, w, h, isEven: isEven! } : null),
    [isColoring, photo, frame, isFrameFine, w, h, isEven],
  );
  const flat = useResult(
    flatWanted,
    async ({ photo, frame, w, h, isEven }) => {
      const made = await inWorker('makeFlat', photo, frame, w, h, isEven);
      return { ...made, url: urlOf(toCanvas(made.flat), 'image/webp') };
    },
    onError,
  );
  const scale = spec ? spec.width / w : 1;
  const speck = spec ? speckOf(spec) : 1;
  const edge = spec ? edgeOf(spec) : 0;
  const splitWanted = useMemo(
    () => (flat.result && count ? { ready: flat.result.ready, count, scale, speck, edge } : null),
    [flat.result, count, scale, speck, edge],
  );
  const split = useResult(
    splitWanted,
    ({ ready, ...options }) => inWorker('separate', ready, options) as Promise<Separation>,
    onError,
  );
  const isPaper = flat.last?.isPaper ?? false;
  const chosen = spec && split.last && choose(split.last.palette, spec, isPaper);
  // Only what changes the shapes, so that another color is there at once.
  const joined = JSON.stringify(chosen?.joined ?? []);
  const leftOut = chosen?.found.flatMap(({ from, isIn }) => (isIn ? [] : from)).join() ?? '';
  const shapesWanted = useMemo(
    () =>
      split.result && smoothness
        ? { picture: split.result, joined, leftOut, scale, tolerance: smoothness }
        : null,
    [split.result, joined, leftOut, scale, smoothness],
  );
  const traced = useResult(
    shapesWanted,
    async ({ picture, joined, leftOut, scale, tolerance }) => {
      const merged = joinColors(picture, JSON.parse(joined));
      const skipped = leftOut.split(',').map((color) => merged.palette.indexOf(color) + 1);
      const shapes: LabelShape[] = await inWorker('shapesOf', merged, { scale, tolerance, skipped });
      return { shapes, palette: merged.palette };
    },
    onError,
  );

  const size = spec && { w: spec.width, h: heightOf(spec) };
  const last = traced.last;
  const shapes: ColorShape[] = (last?.shapes ?? []).map(({ label, curves }) => {
    const from = last!.palette[label - 1]!;
    return { curves, color: chosen?.found.find((color) => color.from === from)?.color ?? from };
  });
  const isBusy = flat.isBusy || split.isBusy || traced.isBusy;

  function finish() {
    if (!size || !flat.last) return;
    const photo = fromBase64(flat.last.url.split(',')[1]!);
    onDone({ shapes, width: size.w, height: size.h, photo });
  }

  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Content
          className="room"
          aria-describedby={undefined}
          // Too much work to lose by one key.
          onEscapeKeyDown={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (!(e.metaKey || e.ctrlKey)) return;
            const key = e.key.toLowerCase();
            if (key !== 'z' && key !== 'y') return;
            e.preventDefault();
            step(key === 'z' && !e.shiftKey ? undo : redo);
          }}
        >
          <header>
            <Dialog.Title>{t('Jiplak dari foto')}</Dialog.Title>
            <ol className="steps">
              <li aria-current={isColoring ? undefined : 'step'}>{t('1. Luruskan')}</li>
              <li aria-current={isColoring ? 'step' : undefined}>{t('2. Warna')}</li>
            </ol>
            <div className="tools">
              <IconButton
                icon={Undo2}
                label={t('Urungkan')}
                shortcut={shortcut('Z')}
                disabled={!history?.past.length}
                onClick={() => step(undo)}
              />
              <IconButton
                icon={Redo2}
                label={t('Ulangi')}
                shortcut={shortcut('Y')}
                disabled={!history?.future.length}
                onClick={() => step(redo)}
              />
              <button type="button" onClick={onCancel}>
                <X size={17} aria-hidden="true" />
                {t('Batalkan')}
              </button>
            </div>
          </header>
          <div className="board">
            {spec && photo && !isColoring && (
              <FrameEditor
                url={photoUrl!}
                width={photo.width}
                height={photo.height}
                frame={spec.frame}
                onChange={(frame, key) => change({ frame }, key)}
              />
            )}
            {size && isColoring && (
              <svg
                className="traced"
                viewBox={`0 0 ${size.w} ${size.h}`}
                role="img"
                aria-label={t('Hasil jiplakan')}
                aria-busy={isBusy}
              >
                {shapes.map(({ color, curves }, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: they have no name, and all change together.
                  <path key={i} fill={color} fillRule="evenodd" d={toPathData(curves)} />
                ))}
                {flat.last && veil > 0 && (
                  <image
                    href={flat.last.url}
                    width={size.w}
                    height={size.h}
                    opacity={veil}
                    preserveAspectRatio="none"
                  />
                )}
              </svg>
            )}
            {(!spec || (isBusy && !shapes.length)) && <p className="hint working">{t('Menghitung…')}</p>}
          </div>
          <div className="settings">
            {spec && !isColoring && (
              <Straighten spec={spec} unit={unit} isFine={isFrameFine} onChange={change}>
                <button
                  type="button"
                  onClick={() => change({ frame: wholeFrame(photo!.width, photo!.height) }, 'whole')}
                >
                  {t('Pakai seluruh foto')}
                </button>
              </Straighten>
            )}
            {spec && isColoring && (
              <Colors
                spec={spec}
                unit={unit}
                found={chosen?.found ?? []}
                isEven={spec.isEven ?? isPaper}
                veil={veil}
                onVeil={setVeil}
                onChange={change}
              />
            )}
          </div>
          <footer>
            {isColoring ? (
              <>
                <button type="button" onClick={() => setIsColoring(false)}>
                  <ArrowLeft size={17} aria-hidden="true" />
                  {t('Kembali')}
                </button>
                <p className="hint" aria-live="polite">
                  {isBusy
                    ? t('Menghitung…')
                    : shapes.length
                      ? t('Bentuk yang terbaca: {n}.', { n: shapes.length })
                      : t('Tidak ada bentuk yang terbaca. Tambah jumlah warna atau ikutkan warna lain.')}
                </p>
                <button type="button" className="strong" disabled={isBusy || !shapes.length} onClick={finish}>
                  <Check size={17} aria-hidden="true" />
                  {t('Masukkan ke desain')}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="strong"
                disabled={!isFrameFine}
                onClick={() => setIsColoring(true)}
              >
                {t('Lanjut')}
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            )}
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface PanelProps {
  spec: TraceSpec;
  unit: LengthUnit;
  onChange: (to: Partial<TraceSpec>) => void;
}

function Straighten({
  spec,
  unit,
  isFine,
  onChange,
  children,
}: PanelProps & { isFine: boolean; children: ReactNode }) {
  return (
    <section>
      <div className="heading">
        <h2>{t('Luruskan')}</h2>
        <Info topic={t('Luruskan')}>
          <p>
            {t(
              'Titik bulat di tengah sisi untuk permukaan yang melengkung, misalnya stiker di tiang atau botol. Biarkan saja kalau permukaannya datar.',
            )}
          </p>
          <p>
            {t(
              'Kotak-kotak di foto menunjukkan hasilnya nanti. Kalau garisnya sejajar dengan tulisan di foto, pojoknya sudah pas.',
            )}
          </p>
          <p>
            {t('Tombol panah menggeser titik yang dipilih sedikit demi sedikit, dengan Shift lebih jauh.')}
          </p>
        </Info>
      </div>
      <p className="hint">
        {t(
          'Tarik keempat pojok ke pojok stiker atau kertas di foto. Yang di luar garis tidak ikut dijiplak.',
        )}
      </p>
      {!isFine && (
        <p className="hint" role="alert" data-bad="true">
          {t('Pojoknya bersilangan. Urutkan lagi: kiri atas, kanan atas, kanan bawah, kiri bawah.')}
        </p>
      )}
      <div className="grid">
        <LengthField
          unit={unit}
          label={t('Lebar sebenarnya')}
          value={spec.width}
          min={5}
          max={2000}
          onChange={(width) => onChange({ width })}
        />
        <LengthField
          unit={unit}
          label={t('Tinggi sebenarnya')}
          value={heightOf(spec)}
          min={1}
          max={5000}
          onChange={(height) => onChange({ ratio: height / spec.width })}
        />
      </div>
      <p className="hint">{t('Tingginya ditebak dari foto. Ubah kalau kamu tahu ukuran aslinya.')}</p>
      {spec.ratio !== null && Math.abs(spec.ratio - ratioOf({ ...spec, ratio: null })) > 0.005 && (
        <button type="button" onClick={() => onChange({ ratio: null })}>
          {t('Tebak lagi tingginya')}
        </button>
      )}
      {children}
    </section>
  );
}

interface ColorsProps extends PanelProps {
  found: { from: string; color: string; isIn: boolean }[];
  isEven: boolean;
  veil: number;
  onVeil: (veil: number) => void;
}

function Colors({ spec, unit, found, isEven, veil, onVeil, onChange }: ColorsProps) {
  const nameOf = (color: string, i: number) => `${i + 1} (${t(colorName(color))})`;
  return (
    <>
      <section>
        <div className="heading">
          <h2>{t('Warna')}</h2>
          <Info topic={t('Warna')}>
            <p>
              {t(
                'Hitung warna di gambar aslinya, termasuk latarnya. Kalau terlalu banyak, bayangan ikut menjadi warna sendiri.',
              )}
            </p>
            <p>
              {t(
                'Matikan warna yang tidak perlu dicetak atau dipotong, misalnya kertasnya. Lubang di dalam huruf ikut terbuka.',
              )}
            </p>
          </Info>
        </div>
        <NumberField
          label={t('Jumlah warna')}
          unit={t('warna')}
          value={spec.count}
          min={2}
          max={MAX_LAYERS}
          onChange={(count) => onChange({ count: Math.round(count) })}
        />
        <ul className="found">
          {found.map(({ from, color, isIn }, i) => (
            <li key={from}>
              <CheckField
                checked={isIn}
                onChange={(isIn) => {
                  const rest = found.filter((other) => !other.isIn && other.from !== from);
                  onChange({ skipped: [...rest.map((other) => other.from), ...(isIn ? [] : [from])] });
                }}
              >
                {t('Warna {name}', { name: nameOf(color, i) })}
              </CheckField>
              <div className="color">
                <input
                  type="color"
                  aria-label={t('Ganti warna {name}', { name: nameOf(color, i) })}
                  value={color}
                  disabled={!isIn}
                  onChange={(e) => onChange({ colors: { ...spec.colors, [from]: e.target.value } })}
                />
              </div>
            </li>
          ))}
        </ul>
        <CheckField checked={isEven} onChange={(isEven) => onChange({ isEven })}>
          {t('Ratakan cahaya (gambar di kertas)')}
        </CheckField>
      </section>
      <section>
        <h2>{t('Garis')}</h2>
        <RangeField
          label={t('Kehalusan garis')}
          value={spec.smoothness}
          {...SMOOTHNESS}
          onChange={(smoothness) => onChange({ smoothness })}
        />
        <LengthField
          unit={unit}
          label={t('Buang bintik di bawah')}
          value={speckOf(spec)}
          min={0.1}
          max={50}
          onChange={(speck) => onChange({ speck })}
        />
        <RangeField label={t('Bandingkan dengan foto')} value={veil} min={0} max={1} onChange={onVeil} />
      </section>
    </>
  );
}
