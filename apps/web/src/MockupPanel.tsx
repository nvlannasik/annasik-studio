import { AlignCenterHorizontal, ImagePlus, Shirt } from 'lucide-react';
import { useId, useRef } from 'react';
import { colorName } from './colors';
import { CheckField, LengthField, NumberField } from './fields';
import { Info } from './Info';
import { t } from './i18n';
import type { LengthUnit } from './settings';
import { type Art, readShirtPhoto } from './shirt';
import { withUnit } from './text';
import type { Design } from './useDesign';

interface MockupPanelProps {
  design: Pick<Design, 'mockup' | 'changeMockup' | 'objects'>;
  art: Art | null;
  unit: LengthUnit;
  is3d: boolean;
  on3d: (is3d: boolean) => void;
  isMeasuring: boolean;
  onMeasure: (isMeasuring: boolean) => void;
  /** What has no color, so it cannot be seen on the shirt. */
  unpainted: string | undefined;
  onError: (e: unknown) => void;
}

const COLORS = ['#1b1b1e', '#f2f2ef', '#8d9094', '#1f2f4f', '#a3202c', '#2f5d4f', '#d9b98c'];
const percent = (part: number) => Math.round(part * 1000) / 10;

export function MockupPanel({
  design,
  art,
  unit,
  is3d,
  on3d,
  isMeasuring,
  onMeasure,
  unpainted,
  onError,
}: MockupPanelProps) {
  const { mockup, changeMockup, objects } = design;
  const { color, chest, x, y, photo } = mockup;
  const file = useRef<HTMLInputElement>(null);
  const id = useId();

  return (
    <>
      <section>
        <div className="heading">
          <h2>{t('Kaos')}</h2>
          <Info topic={t('Kaos')}>
            <p>
              {t('Melihat desain di kaos dalam ukuran sebenarnya. Tidak mengubah apa pun yang dipotong.')}
            </p>
            <p>
              {t(
                'Ukur kaosmu dari sisi ke sisi tepat di bawah lengan, lalu isi di Lebar kaos. Ukuran S, M, dan L berbeda di setiap merek.',
              )}
            </p>
            <p>{t('Warna di layar tidak sama persis dengan warna kaos dan polyflex.')}</p>
          </Info>
        </div>
        {!photo && (
          <>
            <CheckField checked={is3d} onChange={on3d}>
              {t('Putar 3D')}
            </CheckField>
            <fieldset className="shirt-colors">
              <legend className="hidden">{t('Warna kaos')}</legend>
              {COLORS.map((c) => (
                <label key={c} title={t(colorName(c))} style={{ background: c }}>
                  <input
                    type="radio"
                    name="shirt-color"
                    aria-label={t(colorName(c))}
                    checked={color === c}
                    onChange={() => changeMockup({ color: c })}
                  />
                </label>
              ))}
            </fieldset>
            <div className="field">
              <label htmlFor={id}>{t('Warna lain')}</label>
              <div className="color">
                <input
                  id={id}
                  type="color"
                  value={color}
                  onChange={(e) => changeMockup({ color: e.target.value })}
                />
                <span>{color}</span>
              </div>
            </div>
          </>
        )}
        <LengthField
          label={t('Lebar kaos')}
          unit={unit}
          value={chest}
          min={200}
          max={1000}
          onChange={(chest) => changeMockup({ chest })}
        />
        <input
          ref={file}
          data-testid="shirt-file"
          type="file"
          accept=".png,.jpg,.jpeg,.webp"
          hidden
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            e.target.value = '';
            if (!chosen) return;
            readShirtPhoto(chosen).then((photo) => {
              changeMockup({ photo });
              onMeasure(true);
            }, onError);
          }}
        />
        <div className={photo ? 'pair' : undefined}>
          <button type="button" className="wide" onClick={() => file.current?.click()}>
            <ImagePlus size={17} aria-hidden="true" />
            {photo ? t('Ganti foto') : t('Pakai foto kaos sendiri')}
          </button>
          {photo && (
            <button type="button" onClick={() => changeMockup({ photo: undefined })}>
              <Shirt size={17} aria-hidden="true" />
              {t('Kaos bawaan')}
            </button>
          )}
        </div>
        {photo && (
          <>
            <CheckField checked={isMeasuring} onChange={onMeasure}>
              {t('Tampilkan garis ukur')}
            </CheckField>
            {isMeasuring && (
              <>
                <p className="hint">
                  {t(
                    'Geser garisnya di foto: kiri dan kanan ke sisi kaos di bawah lengan, dan satu ke bawah kerah.',
                  )}
                </p>
                <div className="grid">
                  <NumberField
                    label={t('Sisi kiri')}
                    unit="%"
                    value={percent(photo.left)}
                    min={0}
                    max={percent(photo.right) - 5}
                    onChange={(n) => changeMockup({ photo: { ...photo, left: n / 100 } }, 'shirt left')}
                  />
                  <NumberField
                    label={t('Sisi kanan')}
                    unit="%"
                    value={percent(photo.right)}
                    min={percent(photo.left) + 5}
                    max={100}
                    onChange={(n) => changeMockup({ photo: { ...photo, right: n / 100 } }, 'shirt right')}
                  />
                  <NumberField
                    label={t('Bawah kerah')}
                    unit="%"
                    value={percent(photo.collar)}
                    min={0}
                    max={100}
                    onChange={(n) => changeMockup({ photo: { ...photo, collar: n / 100 } }, 'shirt collar')}
                  />
                </div>
              </>
            )}
          </>
        )}
      </section>
      <section>
        <div className="heading">
          <h2>{t('Letak desain')}</h2>
        </div>
        <div className="grid">
          <LengthField
            label={t('Dari kerah')}
            unit={unit}
            value={y}
            min={-1000}
            max={1000}
            onChange={(y) => changeMockup({ y })}
          />
          <LengthField
            label={t('Dari tengah')}
            unit={unit}
            value={x}
            min={-1000}
            max={1000}
            onChange={(x) => changeMockup({ x })}
          />
        </div>
        <button type="button" disabled={x === 0} onClick={() => changeMockup({ x: 0 })}>
          <AlignCenterHorizontal size={17} aria-hidden="true" />
          {t('Ke tengah kaos')}
        </button>
        <p className="hint">
          {!objects.length
            ? t('Belum ada desain. Tambahkan gambar, teks, atau bentuk di kiri.')
            : art
              ? is3d && !photo
                ? t('Geser desain dengan tombol panah atau angka di atas.')
                : t('Ukuran desain {width} × {height}. Geser desainnya langsung di kaos.', {
                    width: withUnit(art.width, unit),
                    height: withUnit(art.height, unit),
                  })
              : t('Beri warna pada objek di tab Objek, atau tambahkan gambar.')}
        </p>
        {art && unpainted && (
          <p className="hint">
            {t('{name} belum diberi warna, jadi tidak terlihat di kaos.', { name: unpainted })}
          </p>
        )}
      </section>
    </>
  );
}
