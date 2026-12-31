import { PenLine, Printer } from 'lucide-react';
import { CardChoiceFields, CardProblems } from './CardChoice';
import { CARD_BLEED_MM } from './card';
import { LengthField, NumberField, SelectField } from './fields';
import { Info } from './Info';
import { t } from './i18n';
import type { Change, Settings } from './settings';
import type { Design } from './useDesign';
import type { Stickers } from './useStickers';

interface StickerPanelProps {
  design: Design;
  stickers: Stickers;
  onSettings: Change<Settings>;
  /** Shows the card itself. */
  onCard: (row: number) => void;
  /** Why the sheet cannot be printed now. */
  problem: string | undefined;
  onPrint: () => void;
  /** Why a pen in the machine cannot draw the sheet now. */
  penProblem: string | undefined;
  onDraw: () => void;
}

/** Which cards become stickers, and the sheet that is printed and cut now. */
export function StickerPanel(p: StickerPanelProps) {
  const { design, stickers, onSettings, onCard, problem, onPrint, penProblem, onDraw } = p;
  const { settings: s, choice, sides, sheets, at, setSheet } = stickers;
  const sheet = sheets[at];
  /** Without a table there is only one card. */
  const nameOf = ({ from, to, isCut }: (typeof sheets)[number], n: number) => {
    const values = { n: n + 1, all: sheets.length, from, to };
    const name = choice.count
      ? from === to
        ? t('Lembar {n} dari {all}: kartu {from}', values)
        : t('Lembar {n} dari {all}: kartu {from} sampai {to}', values)
      : t('Lembar {n} dari {all}', values);
    return isCut ? `${name} (${t('sudah dipotong')})` : name;
  };
  return (
    <section>
      <div className="heading">
        <h2>{t('Stiker kartu')}</h2>
        <Info topic={t('Stiker kartu')}>
          <p>
            {t(
              'Untuk kartu yang permukaannya tidak menerima tinta, misalnya kartu e-money biasa. Kartunya dicetak di stiker A4, lalu mesin memotong tepinya.',
            )}
          </p>
          <p>
            {t(
              'Setiap lembar dicetak bersama 3 tanda silang, dipasang di mesin, dicatat ketiga tandanya, lalu dipotong. App tidak pernah pindah ke lembar berikutnya sendiri.',
            )}
          </p>
          <p>
            {t(
              'Stiker dibuat sedikit lebih kecil dari kartu supaya tidak menonjol di tepinya. Lebihan warna dicetak melewati garis potong, supaya tidak ada tepi putih kalau potongannya bergeser sedikit.',
            )}
          </p>
          <p>
            {t(
              'Setelan pisaunya ada di tab Mesin, sama dengan jenis bahan Stiker hasil print. Setelan bahan lain tidak berubah.',
            )}
          </p>
        </Info>
      </div>
      <CardChoiceFields choice={choice} />
      <NumberField
        label={t('Jumlah tiap kartu')}
        value={s.stickerCopies}
        min={1}
        max={50}
        onChange={(stickerCopies) => onSettings({ stickerCopies })}
      />
      <CardProblems design={design} onRow={onCard} />
      {sheets.length > 1 ? (
        <SelectField
          label={t('Lembar A4')}
          value={at}
          onChange={setSheet}
          options={sheets.map((sheet, n) => [n, nameOf(sheet, n)] as const)}
        />
      ) : (
        sheet?.isCut && <p className="hint">{t('Lembar ini sudah dipotong.')}</p>
      )}
      {sheet && (
        <p className="hint">
          {t('Stiker di lembar ini: {n}.', { n: sheet.count })}{' '}
          {sides.length > 1 && t('Depan dan belakang menjadi stiker sendiri-sendiri.')}
        </p>
      )}
      <button type="button" className="strong" disabled={problem !== undefined} onClick={onPrint}>
        <Printer size={17} aria-hidden="true" />
        {t('Cetak lembar')}
      </button>
      <p className="hint">{problem ?? t('Cetak dengan skala 100%, di kertas stiker yang akan dipotong.')}</p>
      <button type="button" disabled={penProblem !== undefined} onClick={onDraw}>
        <PenLine size={17} aria-hidden="true" />
        {t('Gambar dengan pulpen')}
      </button>
      {(!penProblem || penProblem !== problem) && (
        <p className="hint">
          {penProblem ??
            t('Ganti pisau dengan pulpen dulu. Pojok kanan depan lembar harus tepat di awal potong.')}
        </p>
      )}
      <p className="note">
        {t(
          'Stiker menambah tebal kartu. Cocok untuk kartu yang ditempelkan ke pembaca, bukan untuk mesin yang menelan kartu. Jangan tutupi nomor kartunya.',
        )}
      </p>
      <div className="grid">
        <LengthField
          unit={s.displayUnit}
          label={t('Lebih kecil dari kartu')}
          value={s.stickerInset}
          min={0}
          max={2}
          onChange={(stickerInset) => onSettings({ stickerInset })}
        />
        <LengthField
          unit={s.displayUnit}
          label={t('Lebihan warna')}
          value={s.bleed}
          min={0}
          max={CARD_BLEED_MM}
          onChange={(bleed) => onSettings({ bleed })}
        />
      </div>
    </section>
  );
}
