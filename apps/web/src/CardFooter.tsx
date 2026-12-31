import { Printer, Sticker } from 'lucide-react';
import { useState } from 'react';
import { CardChoiceFields, CardProblems, useCardChoice } from './CardChoice';
import { isPrintable } from './colors';
import { t, tKnown } from './i18n';
import { type Design, type DesignObject, nameOf } from './useDesign';

interface CardFooterProps {
  design: Design;
  isBack: boolean;
  /** One list of objects for each card. */
  onPrint: (cards: DesignObject[][]) => void;
  /** Shows the sheet of stickers. Absent when the cards themselves are printed. */
  onSheet: (() => void) | undefined;
  onSay: (text: string) => void;
  onError: (e: unknown) => void;
}

/** What to look at before printing, and which cards are printed. */
export function CardFooter({ design, isBack, onPrint, onSheet, onSay, onError }: CardFooterProps) {
  const { card, setRow, shown } = design;
  const choice = useCardChoice(design, 'one');
  const [isBusy, setIsBusy] = useState(false);
  // A frame without a photo is printed on the cards that have one.
  const isEmpty = !shown.some((o) => isPrintable(o) || o.fromData);
  const n = choice.rows.length;
  async function print() {
    setIsBusy(true);
    if (n > 1) onSay(t('Menyiapkan {n} kartu untuk dicetak…', { n }));
    try {
      onPrint(await design.cardsFor(choice.rows));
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
      <CardProblems design={design} onRow={setRow} />
      {isEmpty && <p className="hint">{t('Belum ada yang dicetak di sisi ini.')}</p>}
      {onSheet ? (
        <button type="button" className="strong wide" onClick={onSheet}>
          <Sticker size={18} aria-hidden="true" />
          {t('Lihat lembar stiker')}
        </button>
      ) : (
        <>
          <CardChoiceFields choice={choice} />
          <button type="button" className="strong wide" disabled={isEmpty || isBusy} onClick={print}>
            <Printer size={18} aria-hidden="true" />
            {!card?.hasBack ? t('Cetak kartu') : isBack ? t('Cetak sisi belakang') : t('Cetak sisi depan')}
            {n > 1 && ` (${n})`}
          </button>
        </>
      )}
    </footer>
  );
}
