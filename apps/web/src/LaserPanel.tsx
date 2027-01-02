import { Crosshair, Scissors } from 'lucide-react';
import { CheckField } from './fields';
import { t } from './i18n';
import type { Change, Settings } from './settings';
import { withUnit } from './text';

interface LaserPanelProps {
  settings: Settings;
  onSettings: Change<Settings>;
  canCut: boolean;
  onCut: () => void;
  /** Whether the cross is there, and nothing was saved for it yet. */
  isCut: boolean;
  /** Whether the blade was moved since. */
  canSave: boolean;
  onSave: () => void;
}

/** Measures how far the dot of the laser is from the blade. */
export function LaserPanel({
  settings: s,
  onSettings,
  canCut,
  onCut,
  isCut,
  canSave,
  onSave,
}: LaserPanelProps) {
  return (
    <section>
      <h2>{t('Titik laser')}</h2>
      {s.laser && (
        <>
          <CheckField checked={s.laserOn} onChange={(laserOn) => onSettings({ laserOn })}>
            {t('Bidik tanda dengan titik merah')}
          </CheckField>
          <p className="hint">
            {t(
              s.laser[0] <= 0
                ? s.laser[1] <= 0
                  ? 'Titik merah ada {across} di kanan dan {along} di depan pisau.'
                  : 'Titik merah ada {across} di kanan dan {along} di belakang pisau.'
                : s.laser[1] <= 0
                  ? 'Titik merah ada {across} di kiri dan {along} di depan pisau.'
                  : 'Titik merah ada {across} di kiri dan {along} di belakang pisau.',
              {
                across: withUnit(Math.abs(s.laser[0]), s.displayUnit),
                along: withUnit(Math.abs(s.laser[1]), s.displayUnit),
              },
            )}
          </p>
        </>
      )}
      <p className="hint">
        {isCut
          ? t(
              'Nyalakan laser di panel mesin: tekan Setup sampai menu Laser, lalu V+. Geser sampai titik merah tepat di tengah tanda + yang baru dipotong, lalu simpan. Jangan menatap langsung ke lasernya.',
            )
          : t(
              'Kalau mesinmu punya laser, tanda + di lembar cetak bisa dibidik dengan titik merahnya. Ukur dulu jaraknya dari pisau: pasang bahan bekas, lalu potong satu tanda +. Ukur lagi setelah pisau dilepas.',
            )}
      </p>
      {!isCut && (
        <p className="hint">
          {t(
            'Tanda + dipotong tepat di posisi pisau sekarang. Jadi bidikan dengan ujung pisau juga bisa diperiksa: bidik tanda + di lembar, potong, lalu lihat apakah keduanya berimpit.',
          )}
        </p>
      )}
      {isCut && (
        <button type="button" className="strong" disabled={!canSave} onClick={onSave}>
          <Crosshair size={17} aria-hidden="true" />
          {t('Simpan letak laser')}
        </button>
      )}
      <button type="button" className="cuts" disabled={!canCut} onClick={onCut}>
        <Scissors size={17} aria-hidden="true" />
        {t('Potong tanda + kecil')}
      </button>
    </section>
  );
}
