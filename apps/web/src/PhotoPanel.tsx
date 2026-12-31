import { ImageUp, Maximize2 } from 'lucide-react';
import { useRef } from 'react';
import { RangeField } from './fields';
import { t } from './i18n';
import type { Design, DesignObject } from './useDesign';

/** The picture inside its frame, on a card. */
export function PhotoPanel({
  object,
  design,
  onReplace,
}: {
  object: DesignObject;
  design: Design;
  onReplace: (file: File) => void;
}) {
  const { id, photo, shape } = object;
  const input = useRef<HTMLInputElement>(null);
  if (!photo || !shape) return null;
  return (
    <section>
      <div className="heading">
        <h2>{t('Gambar')}</h2>
      </div>
      <div className="pair">
        <button type="button" onClick={() => input.current?.click()}>
          <ImageUp size={17} aria-hidden="true" />
          {t('Ganti gambar')}
        </button>
        <button type="button" onClick={() => design.coverCard(id)}>
          <Maximize2 size={17} aria-hidden="true" />
          {t('Penuhi kartu')}
        </button>
        <input
          ref={input}
          data-testid="photo-file"
          type="file"
          accept=".png,.jpg,.jpeg,.webp"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onReplace(file);
            e.target.value = '';
          }}
        />
      </div>
      <fieldset>
        <legend>{t('Bingkai')}</legend>
        <div className="segments two">
          {(
            [
              ['box', 'Kotak'],
              ['ellipse', 'Oval'],
            ] as const
          ).map(([kind, name]) => (
            <label key={kind}>
              <input
                type="radio"
                name="frame"
                checked={shape.kind === kind}
                onChange={() => design.changeShape(id, { kind })}
              />
              <span>{t(name)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <RangeField
        label={t('Perbesar gambar')}
        value={photo.zoom}
        min={1}
        max={5}
        onChange={(zoom) => design.changePhoto(id, { zoom })}
      />
      <RangeField
        label={t('Geser gambar kiri-kanan')}
        value={photo.x}
        min={0}
        max={1}
        onChange={(x) => design.changePhoto(id, { x })}
      />
      <RangeField
        label={t('Geser gambar atas-bawah')}
        value={photo.y}
        min={0}
        max={1}
        onChange={(y) => design.changePhoto(id, { y })}
      />
      <p className="hint">
        {t(
          'Gambar selalu memenuhi bingkainya. Sisi yang pas dengan bingkai baru bisa digeser setelah diperbesar.',
        )}
      </p>
    </section>
  );
}
