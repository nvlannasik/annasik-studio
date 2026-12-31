import { Ruler } from 'lucide-react';
import type { ReactNode } from 'react';
import { type Card, NEW_CARD, paperOf } from './card';
import { CheckField, LengthField, NumberField } from './fields';
import { Info } from './Info';
import { t } from './i18n';
import { type Change, paperPlaceOf, type Settings } from './settings';
import { format } from './text';

interface CardPanelProps {
  card: Card;
  onCard: Change<Card>;
  settings: Settings;
  onSettings: Change<Settings>;
  onTest: () => void;
  /** Shown when stickers are made, in place of how the card lies in the printer. */
  children: ReactNode;
}

/** What is made of the card, its size, and how it lies in the printer. */
export function CardPanel({ card, onCard, settings: s, onSettings, onTest, children }: CardPanelProps) {
  const { width, height, radius, hasBack } = card;
  const paper = paperOf(card, paperPlaceOf(s));
  const isUpright = height > width;
  const isStandard =
    Math.max(width, height) === NEW_CARD.width && Math.min(width, height) === NEW_CARD.height;
  return (
    <>
      <section>
        <fieldset>
          <legend>{t('Hasil cetak')}</legend>
          <div className="segments two">
            {(
              [
                ['Kartunya langsung', false],
                ['Stiker untuk kartu', true],
              ] as const
            ).map(([name, cardSticker]) => (
              <label key={name}>
                <input
                  type="radio"
                  name="result"
                  checked={s.cardSticker === cardSticker}
                  onChange={() => onSettings({ cardSticker })}
                />
                <span>{t(name)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>
      {s.cardSticker && children}
      <section>
        <div className="heading">
          <h2>{t('Ukuran kartu')}</h2>
          <Info topic={t('Ukuran kartu')}>
            <p>{t('ID card, kartu ATM, dan kartu e-money semuanya 85,6 x 54 mm.')}</p>
            <p>
              {t(
                'Garis putus-putus di gambar adalah garis aman, 3 mm dari tepi. Letakkan teks di dalamnya. Latar sebaiknya melewati tepi kartu 2 mm, dengan Penuhi kartu.',
              )}
            </p>
          </Info>
        </div>
        <fieldset>
          <legend>{t('Arah kartu')}</legend>
          <div className="segments two">
            {(
              [
                ['Rebah', false],
                ['Tegak', true],
              ] as const
            ).map(([name, upright]) => (
              <label key={name}>
                <input
                  type="radio"
                  name="upright"
                  checked={isUpright === upright}
                  onChange={() => onCard({ width: height, height: width })}
                />
                <span>{t(name)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid">
          <LengthField
            unit={s.displayUnit}
            label={t('Lebar kartu')}
            value={width}
            min={20}
            max={300}
            onChange={(width) => onCard({ width })}
          />
          <LengthField
            unit={s.displayUnit}
            label={t('Tinggi kartu')}
            value={height}
            min={20}
            max={300}
            onChange={(height) => onCard({ height })}
          />
          <LengthField
            unit={s.displayUnit}
            label={t('Sudut bulat')}
            value={radius}
            min={0}
            max={50}
            onChange={(radius) => onCard({ radius })}
          />
        </div>
        {!isStandard && (
          <button
            type="button"
            onClick={() =>
              onCard({
                width: isUpright ? NEW_CARD.height : NEW_CARD.width,
                height: isUpright ? NEW_CARD.width : NEW_CARD.height,
              })
            }
          >
            {t('Pakai ukuran ID card')}
          </button>
        )}
        <CheckField checked={hasBack} onChange={(hasBack) => onCard({ hasBack })}>
          {t('Ada sisi belakang')}
        </CheckField>
      </section>
      {!s.cardSticker && (
        <section>
          <div className="heading">
            <h2>{t('Letak di printer')}</h2>
            <Info topic={t('Letak di printer')}>
              <p>
                {t(
                  'Di dialog cetak, pilih skala 100%, margin “Tidak ada”, dan ukuran kertas yang sama dengan kartunya. Kalau ukuran atau baki kartu tidak ada di sana, simpan sebagai PDF, lalu cetak dari app Epson.',
                )}
              </p>
              <p>
                {t(
                  'Baki printer dan kartu tidak pernah tepat sama. Cetak kartu uji di kertas biasa dulu, lalu di satu kartu. Baca angka di tepi kartu yang sebenarnya: 1 mm di tepi kiri berarti geser 1 mm ke kanan, dan 1 mm di tepi kanan berarti geser 1 mm ke kiri. Atas dan bawah sama.',
                )}
              </p>
              <p>
                {t('Depan dan belakang dicetak terpisah. Balik kartunya sendiri setelah tintanya kering.')}
              </p>
            </Info>
          </div>
          <CheckField checked={s.cardTurned} onChange={(cardTurned) => onSettings({ cardTurned })}>
            {t('Putar 90° di kertas')}
          </CheckField>
          <div className="grid">
            <NumberField
              label={t('Geser ke kanan')}
              unit="mm"
              value={s.cardRight}
              min={-5}
              max={5}
              step={0.1}
              onChange={(cardRight) => onSettings({ cardRight })}
            />
            <NumberField
              label={t('Geser ke bawah')}
              unit="mm"
              value={s.cardDown}
              min={-5}
              max={5}
              step={0.1}
              onChange={(cardDown) => onSettings({ cardDown })}
            />
          </div>
          <button type="button" onClick={onTest}>
            <Ruler size={17} aria-hidden="true" />
            {t('Cetak kartu uji')}
          </button>
          <p className="hint">
            {t('Ukuran kertasnya {width} x {height} mm. Angka minus menggeser ke kiri atau ke atas.', {
              width: format(paper.width),
              height: format(paper.height),
            })}
          </p>
        </section>
      )}
    </>
  );
}
