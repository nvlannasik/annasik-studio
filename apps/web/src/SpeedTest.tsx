import { Info } from './Info';
import { t } from './i18n';

/** For the `V` of DMPL. Its unit is not known, so these are only far enough apart to see a difference. */
const VELOCITIES = [
  ['Garis pelan (V5)', 5],
  ['Garis cepat (V20)', 20],
] as const;

interface SpeedTestProps {
  isDmpl: boolean;
  canCut: boolean;
  onLine: (velocity: number) => void;
}

/** Finds out whether the machine takes its speed from the app when it is spoken to in DMPL. */
export function SpeedTest({ isDmpl, canCut, onLine }: SpeedTestProps) {
  return (
    <section>
      <details>
        <summary>{t('Tes kecepatan lewat DMPL')}</summary>
        <div className="heading">
          <p className="hint">{t('Untuk tahu apakah mesinmu menerima kecepatan dari app. Pakai pulpen.')}</p>
          <Info topic={t('Tes kecepatan lewat DMPL')}>
            <p>
              {t(
                'Mesin ini mengabaikan kecepatan dalam HPGL. DMPL adalah bahasa lain yang mungkin dikenalnya. Belum pernah dites di mesin ini.',
              )}
            </p>
            <p>
              {t(
                'Tiap tombol menggambar garis 15 cm bolak-balik. Kalau waktunya jauh berbeda, kecepatan bisa diatur dari app. Kalau sama, hanya bisa dari panel.',
              )}
            </p>
          </Info>
        </div>
        <ol className="steps">
          <li>{t('Pasang pulpen, dan kertas selebar minimal 16 cm.')}</li>
          <li>
            {t(
              'Putuskan mesin dan tekan Reset. Kepala pergi ke ujung kanan dan Origin terhapus, jadi geser lagi ke pojok kanan depan kertas dan tekan Origin.',
            )}
          </li>
          <li>{t('Pilih DMPL sebagai Bahasa perintah di Pengaturan mesin, lalu hubungkan lagi.')}</li>
          <li>
            {t(
              'Klik satu tombol, lalu ukur waktunya dari pulpen turun sampai naik. Setelah mesin berhenti, ulangi dengan tombol lainnya.',
            )}
          </li>
          <li>{t('Setelah selesai, putuskan mesin, tekan Reset, dan pilih HPGL lagi.')}</li>
        </ol>
        <div className="grid">
          {VELOCITIES.map(([name, velocity]) => (
            <button
              key={velocity}
              type="button"
              className="cuts"
              disabled={!canCut || !isDmpl}
              onClick={() => onLine(velocity)}
            >
              {t(name)}
            </button>
          ))}
        </div>
        <p className="hint">
          {t(
            'Garis ini tidak bisa dibatalkan dari app. Kalau gerakannya aneh, tekan Offline/Pause atau matikan mesin.',
          )}
        </p>
      </details>
    </section>
  );
}
