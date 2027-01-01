import { useEffect, useRef } from 'react';
import { FieldButtons } from './FieldButtons';
import { CheckField, LengthField, NumberField, SelectField } from './fields';
import { roomFor } from './fill';
import { canReadLocalFonts, type FontChoice, readLocalFonts, readUploadedFont } from './fonts';
import { Info } from './Info';
import { t } from './i18n';
import type { LengthUnit } from './settings';
import { hasFields } from './table';
import type { Design, DesignObject, TextSpec } from './useDesign';

interface TextPanelProps {
  object: DesignObject;
  unit: LengthUnit;
  design: Design;
  onError: (e: unknown) => void;
}

const GROUPS: FontChoice['group'][] = ['Bawaan', 'Unggahan', 'Di komputer ini'];
const OUTLINE_MM = 2;
const ALIGN = [
  ['left', 'Kiri'],
  ['center', 'Tengah'],
  ['right', 'Kanan'],
] as const;

export function TextPanel({ object, unit, design, onError }: TextPanelProps) {
  const { id } = object;
  /** `scale` is from the size it is made at to its real size. */
  const { spec, scale } = object.text!;
  const { fonts, addFonts, isNew, card } = design;
  const change = (to: Partial<TextSpec>) => design.changeText(id, to);
  const text = useRef<HTMLTextAreaElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const hasLocal = fonts.some((f) => f.group === 'Di komputer ini');
  const isMultiLine = spec.text.includes('\n');
  // On a card, words from the table may be longer than there is room for.
  const layout = object.filled?.layout ?? object;
  const room = card && hasFields(spec.text) ? Math.round(roomFor(layout, card) * 10) / 10 : null;
  const { maxWidth } = layout.text!;
  const share = Math.round((scale / layout.text!.scale) * 100);

  useEffect(() => {
    if (isNew) text.current?.select();
  }, [isNew]);

  async function openFont(file: File | undefined) {
    if (!file) return;
    try {
      const font = await readUploadedFont(file);
      addFonts([font]);
      change({ fontId: font.id });
    } catch (e) {
      onError(e);
    }
  }

  return (
    <section>
      <div className="heading">
        <h2>{t('Teks')}</h2>
        <Info topic={t('Teks')}>
          {card && (
            <p>{t('Rata menentukan sisi yang tetap saat tulisannya berubah: kiri, tengah, atau kanan.')}</p>
          )}
          <p>{t('Tekan Enter untuk baris baru. Ukuran huruf diatur lewat Tinggi atau Lebar di bawah.')}</p>
          {!card && (
            <p>
              {t(
                'Gabungkan huruf untuk font sambung, supaya pisau tidak memotong di pertemuan huruf dan nama terkelupas utuh. Matikan kalau tiap huruf ingin terpisah.',
              )}
            </p>
          )}
          {!card && (
            <p>
              {t(
                'Garis tepi mengelilingi seluruh teks, misalnya untuk alas stiker nama. Jaraknya ikut membesar saat teksnya diperbesar.',
              )}
            </p>
          )}
          <p>
            {t(
              'Font sendiri harus berupa file TTF atau OTF. Font unggahan perlu dibuka lagi setelah halaman dimuat ulang.',
            )}
          </p>
        </Info>
      </div>
      <div className="field">
        <label htmlFor="text">{t('Teks')}</label>
        <textarea
          id="text"
          ref={text}
          rows={Math.min(5, spec.text.split('\n').length + 1)}
          value={spec.text}
          onChange={(e) => change({ text: e.target.value })}
        />
      </div>
      {card && <FieldButtons columns={design.columns} input={text} onChange={(text) => change({ text })} />}
      <div className="field">
        <label htmlFor="font">Font</label>
        <select id="font" value={spec.fontId} onChange={(e) => change({ fontId: e.target.value })}>
          {GROUPS.map((group) => {
            const members = fonts.filter((f) => f.group === group);
            return (
              members.length > 0 && (
                <optgroup key={group} label={t(group)}>
                  {members.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </optgroup>
              )
            );
          })}
        </select>
      </div>
      <div className="pair">
        <button type="button" onClick={() => upload.current?.click()}>
          {t('Unggah font')}
        </button>
        {canReadLocalFonts() && !hasLocal && (
          <button type="button" onClick={() => readLocalFonts().then(addFonts, onError)}>
            {t('Font komputer')}
          </button>
        )}
        <input
          ref={upload}
          data-testid="font-file"
          type="file"
          accept=".ttf,.otf"
          hidden
          onChange={(e) => {
            openFont(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {/* Nothing of a card is cut. */}
      {!card && (
        <>
          <CheckField checked={spec.weld} onChange={(weld) => change({ weld })}>
            {t('Gabungkan huruf yang bersentuhan')}
          </CheckField>
          <SelectField
            label={t('Garis yang dipotong')}
            value={spec.cut}
            onChange={(cut) => change({ cut, outline: spec.outline || OUTLINE_MM / scale })}
            options={[
              ['text', t('Huruf saja')],
              ['both', t('Huruf dan garis tepi')],
              ['outline', t('Garis tepi saja')],
            ]}
          />
        </>
      )}
      <div className="grid">
        {spec.cut !== 'text' && (
          <LengthField
            unit={unit}
            label={t('Jarak garis tepi')}
            value={Math.round(spec.outline * scale * 100) / 100}
            min={0.1}
            max={50}
            onChange={(mm) => change({ outline: mm / scale })}
          />
        )}
        <NumberField
          label={t('Jarak huruf')}
          unit="%"
          value={Math.round(spec.letterSpacing * 100)}
          min={-50}
          max={200}
          onChange={(percent) => change({ letterSpacing: percent / 100 })}
        />
        <NumberField
          label={t('Lebar huruf')}
          unit="%"
          value={Math.round(spec.stretch * 100)}
          min={10}
          max={1000}
          onChange={(percent) => change({ stretch: percent / 100 })}
        />
        {isMultiLine && (
          <NumberField
            label={t('Jarak baris')}
            unit="%"
            value={Math.round(spec.lineHeight * 100)}
            min={20}
            max={500}
            step={5}
            onChange={(percent) => change({ lineHeight: percent / 100 })}
          />
        )}
      </div>
      {(isMultiLine || card) && (
        <fieldset>
          <legend>{t('Rata')}</legend>
          <div className="segments three">
            {ALIGN.map(([align, name]) => (
              <label key={align}>
                <input
                  type="radio"
                  name="align"
                  checked={spec.align === align}
                  onChange={() => change({ align })}
                />
                <span>{t(name)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {room !== null && (
        <>
          <CheckField
            checked={maxWidth === undefined}
            onChange={(isAuto) => design.setMaxWidth(id, isAuto ? undefined : Math.max(1, room))}
          >
            {t('Kecilkan supaya tidak melewati garis aman')}
          </CheckField>
          {maxWidth !== undefined && (
            <div className="grid">
              <LengthField
                unit={unit}
                label={t('Lebar maksimal')}
                value={maxWidth}
                min={1}
                max={300}
                onChange={(mm) => design.setMaxWidth(id, mm)}
              />
            </div>
          )}
          {share < 100 && (
            <p className="hint">
              {t('Di kartu ini hurufnya dikecilkan menjadi {n}%, supaya muat.', { n: share })}
            </p>
          )}
        </>
      )}
    </section>
  );
}
