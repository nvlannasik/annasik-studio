import { useState } from 'react';
import { NumberField, SelectField } from './fields';
import { t } from './i18n';
import { useCardCheck } from './useCardCheck';
import type { Design } from './useDesign';

type Which = 'one' | 'all' | 'range';

/** Which cards of the table are printed. */
export function useCardChoice({ data, row }: Design, first: Which) {
  const count = data.rows.length;
  const [which, setWhich] = useState(first);
  const [range, setRange] = useState({ from: 1, to: 2 });
  const [from, to] =
    count < 2 || which === 'one'
      ? [row, row]
      : which === 'all'
        ? [0, count - 1]
        : [Math.min(range.from, count) - 1, Math.min(range.to, count) - 1];
  const rows = Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  return { count, row, which, setWhich, setRange, from, to, rows };
}
export type CardChoice = ReturnType<typeof useCardChoice>;

export function CardChoiceFields({ choice }: { choice: CardChoice }) {
  const { count, row, which, setWhich, setRange, from, to } = choice;
  if (count < 2) return null;
  return (
    <>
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
      {which === 'range' && (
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
    </>
  );
}

/** The cards to look at before printing. One of them is shown with `onRow`. */
export function CardProblems({ design, onRow }: { design: Design; onRow: (row: number) => void }) {
  const problems = useCardCheck(design);
  if (!problems.length) return null;
  return (
    <div className="note problems">
      <p>{t('{n} kartu perlu diperiksa:', { n: problems.length })}</p>
      <ul>
        {problems.map((p) => (
          <li key={p.row}>
            <button type="button" onClick={() => onRow(p.row)}>
              <b>{p.name || t('Kartu {n}', { n: p.row + 1 })}</b> ({p.what.join(', ')})
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
