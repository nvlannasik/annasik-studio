import { useRef } from 'react';
import { FieldButtons } from './FieldButtons';
import { Info } from './Info';
import { t } from './i18n';
import type { Design } from './useDesign';

/** What a QR code on a card says. */
export function QrPanel({ id, text, design }: { id: number; text: string; design: Design }) {
  const input = useRef<HTMLTextAreaElement>(null);
  const change = (text: string) => design.changeQr(id, text);
  return (
    <section>
      <div className="heading">
        <h2>{t('Kode QR')}</h2>
        <Info topic={t('Kode QR')}>
          <p>
            {t(
              'Isinya boleh alamat web, nomor, atau tulisan lain, dan boleh memakai kolom dari tabel data. Makin pendek isinya, makin besar kotaknya, dan makin mudah dibaca kamera.',
            )}
          </p>
          <p>{t('Tepi putih di sekelilingnya diperlukan supaya kamera menemukan kodenya.')}</p>
          <p>{t('Coba baca dengan ponsel dari satu kartu sebelum mencetak semuanya.')}</p>
        </Info>
      </div>
      <div className="field">
        <label htmlFor="qr">{t('Isi QR')}</label>
        <textarea id="qr" ref={input} rows={2} value={text} onChange={(e) => change(e.target.value)} />
      </div>
      <FieldButtons columns={design.columns} input={input} onChange={change} />
    </section>
  );
}
