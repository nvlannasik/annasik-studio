import { ImageUp, Maximize2 } from 'lucide-react';
import { useRef } from 'react';
import { CheckField, RangeField } from './fields';
import { t } from './i18n';
import { rowName } from './table';
import type { Design, DesignObject, Photo } from './useDesign';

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
  const { id, photo, shape, fromData } = object;
  const { data, row } = design;
  const input = useRef<HTMLInputElement>(null);
  if (!shape) return null;
  /** The photo of a person is moved in its own row, so the others stay as they are. */
  const isOfRow = fromData && data.rows.length > 0;
  const name = rowName(data, row) || t('Kartu {n}', { n: row + 1 });
  const change = (to: Partial<Photo>) =>
    isOfRow
      ? design.changeRow(
          (r) => (r.photo ? { ...r, photo: { ...r.photo, ...to } } : r),
          `row photo ${Object.keys(to)}`,
        )
      : design.changePhoto(id, to);
  return (
    <section>
      <div className="heading">
        <h2>{t('Gambar')}</h2>
      </div>
      <div className="pair">
        <button type="button" onClick={() => input.current?.click()}>
          <ImageUp size={17} aria-hidden="true" />
          {isOfRow
            ? photo
              ? t('Ganti foto')
              : t('Pilih foto')
            : photo
              ? t('Ganti gambar')
              : t('Pilih gambar')}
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
      <CheckField checked={fromData === true} onChange={(isOn) => design.setFromData(id, isOn)}>
        {t('Foto dari data, berbeda di setiap kartu')}
      </CheckField>
      {fromData && !isOfRow && (
        <p className="hint">{t('Isi tabelnya di tab Data, lalu pilih fotonya di sana.')}</p>
      )}
      {isOfRow && !photo && <p className="note">{t('Foto untuk {name} belum ada.', { name })}</p>}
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
      {photo && (
        <>
          <RangeField
            label={t('Perbesar gambar')}
            value={photo.zoom}
            min={1}
            max={5}
            onChange={(zoom) => change({ zoom })}
          />
          <RangeField
            label={t('Geser gambar kiri-kanan')}
            value={photo.x}
            min={0}
            max={1}
            onChange={(x) => change({ x })}
          />
          <RangeField
            label={t('Geser gambar atas-bawah')}
            value={photo.y}
            min={0}
            max={1}
            onChange={(y) => change({ y })}
          />
          <p className="hint">
            {t(
              'Gambar selalu memenuhi bingkainya. Sisi yang pas dengan bingkai baru bisa digeser setelah diperbesar.',
            )}
            {isOfRow && ` ${t('Letak ini hanya berlaku untuk {name}.', { name })}`}
          </p>
        </>
      )}
    </section>
  );
}
