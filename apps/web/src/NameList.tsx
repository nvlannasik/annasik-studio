import { useState } from 'react';
import { Info } from './Info';
import { t } from './i18n';
import { readNames } from './names';
import { type DesignObject, nameOf } from './useDesign';

/** More would take the browser too long. */
const MOST = 200;

interface NameListProps {
  /** The texts that change, in the order of the columns. */
  texts: DesignObject[];
  list: string;
  onList: (list: string) => void;
  onMake: (rows: string[][]) => Promise<void>;
}

export function NameList({ texts, list, onList, onMake }: NameListProps) {
  const [isBusy, setIsBusy] = useState(false);
  const { rows, wrong } = readNames(list, texts.length);
  const columns = texts.map(nameOf);
  return (
    <section>
      <details>
        <summary>{t('Daftar nama')}</summary>
        <div className="heading">
          <p className="hint">
            {columns.length > 1
              ? t('Satu orang per baris, dipisah koma: {columns}.', { columns: columns.join(', ') })
              : t('Satu nama per baris. Semuanya memakai huruf dan tinggi yang sama.')}
          </p>
          <Info topic={t('Daftar nama')}>
            <p>
              {t(
                'Objek yang dipilih dibuat ulang untuk setiap orang, dengan teksnya diganti. Untuk nama dan nomor, pilih keduanya dulu.',
              )}
            </p>
            <p>{t('Daftar bisa disalin langsung dari Excel atau Google Sheets.')}</p>
            <p>
              {t(
                'Atur font, ukuran, dan warnanya sebelum membuat. Kalau ada yang mau diubah untuk semua, klik Urungkan, ubah, lalu buat lagi. Daftarnya masih ada.',
              )}
            </p>
          </Info>
        </div>
        <div className="field">
          <label htmlFor="names">{t('Nama')}</label>
          <textarea
            id="names"
            rows={6}
            placeholder={columns.length > 1 ? 'Budi, 10\nSiti, 7' : 'Budi\nSiti'}
            value={list}
            onChange={(e) => onList(e.target.value)}
          />
        </div>
        {wrong.length > 0 && (
          <p className="problem">
            {t('Baris {lines} punya lebih banyak kolom daripada teks yang dipilih ({n}).', {
              lines: wrong.join(', '),
              n: columns.length,
            })}
          </p>
        )}
        {rows.length > MOST && (
          <p className="problem">{t('Paling banyak {n} orang sekaligus.', { n: MOST })}</p>
        )}
        <button
          type="button"
          disabled={isBusy || !rows.length || wrong.length > 0 || rows.length > MOST}
          onClick={async () => {
            setIsBusy(true);
            await onMake(rows);
            setIsBusy(false);
          }}
        >
          {t('Buat untuk {n} orang', { n: rows.length })}
        </button>
      </details>
    </section>
  );
}
