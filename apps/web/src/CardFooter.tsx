import { Printer } from 'lucide-react';
import { useState } from 'react';
import { isPrintable } from './colors';
import { NumberField, SelectField } from './fields';
import { t, tKnown } from './i18n';
import { useCardCheck } from './useCardCheck';
import { type Design, type DesignObject, nameOf } from './useDesign';

interface CardFooterProps {
  design: Design;
  isBack: boolean;
  /** One list of objects for each card. */
  onPrint: (cards: DesignObject[][]) => void;
  onSay: (text: string) => void;
  onError: (e: unknown) => void;
}

/** What to look at before printing, and which cards are printed. */
export function CardFooter({ design, isBack, onPrint, onSay, onError }: CardFooterProps) {
  const { card, data, row, setRow, shown } = design;
  const problems = useCardCheck(design);
  const count = data.rows.length;
  const [which, setWhich] = useState<'one' | 'all' | 'range'>('one');
  const [range, setRange] = useState({ from: 1, to: 2 });
  const [isBusy, setIsBusy] = useState(false);
  const [from, to] =
    count < 2 || which === 'one'
      ? [row, row]
      : which === 'all'
        ? [0, count - 1]
        : [Math.min(range.from, count) - 1, Math.min(range.to, count) - 1];
  const rows = Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  // A frame without a photo is printed on the cards that have one.
  const isEmpty = !shown.some((o) => isPrintable(o) || o.fromData);
  const n = rows.length;
  async function print() {
    setIsBusy(true);
    if (n > 1) onSay(t('Menyiapkan {n} kartu untuk dicetak…', { n }));
    try {
      onPrint(await design.cardsFor(rows));
    } catch (e) {
      onError(e);
    }
    setIsBusy(false);
  }
  return (
    <footer>
      {/* Those of texts are among the problems. */}
      {shown
        .filter((o) => !o.text)
        .flatMap((o) => o.notes.map((note) => `${nameOf(o)}: ${tKnown(note)}`))
        .map((text) => (
          <p key={text} className="note">
            {text}
          </p>
        ))}
      {problems.length > 0 && (
        <div className="note problems">
          <p>{t('{n} kartu perlu diperiksa:', { n: problems.length })}</p>
          <ul>
            {problems.map((p) => (
              <li key={p.row}>
                <button type="button" onClick={() => setRow(p.row)}>
                  <b>{p.name || t('Kartu {n}', { n: p.row + 1 })}</b> ({p.what.join(', ')})
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {isEmpty && <p className="hint">{t('Belum ada yang dicetak di sisi ini.')}</p>}
      {count > 1 && (
        <SelectField
          label={t('Kartu yang dicetak')}
          value={which}
          onChange={setWhich}
          options={[
            ['one', t('Yang terlihat (nomor {n})', { n: row + 1 })],
            ['all', t('Semua ({n})', { n: count })],
            ['range', t('Dari nomor sampai nomor')],
          ]}
        />
      )}
      {count > 1 && which === 'range' && (
        <div className="grid">
          <NumberField
            label={t('Dari nomor')}
            value={from + 1}
            min={1}
            max={to + 1}
            onChange={(from) => setRange({ from, to: to + 1 })}
          />
          <NumberField
            label={t('Sampai nomor')}
            value={to + 1}
            min={from + 1}
            max={count}
            onChange={(to) => setRange({ from: from + 1, to })}
          />
        </div>
      )}
      <button type="button" className="strong wide" disabled={isEmpty || isBusy} onClick={print}>
        <Printer size={18} aria-hidden="true" />
        {!card?.hasBack ? t('Cetak kartu') : isBack ? t('Cetak sisi belakang') : t('Cetak sisi depan')}
        {n > 1 && ` (${n})`}
      </button>
    </footer>
  );
}
