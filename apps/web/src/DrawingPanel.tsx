import { t } from './i18n';

/** What can only be done with something that was traced here, because its curves are known. */
export function DrawingPanel({ onEdit, onSaveSvg }: { onEdit: () => void; onSaveSvg: () => void }) {
  return (
    <section>
      <h2>{t('Jiplakan')}</h2>
      <p className="hint">{t('Geser titiknya, haluskan garisnya, atau tambah dan hapus bentuk.')}</p>
      <div className="grid">
        <button type="button" onClick={onEdit}>
          {t('Edit titik')}
        </button>
        <button type="button" onClick={onSaveSvg}>
          {t('Unduh SVG')}
        </button>
      </div>
    </section>
  );
}
