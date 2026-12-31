import { ChevronLeft, ChevronRight } from 'lucide-react';
import { IconButton } from './IconButton';
import { t } from './i18n';
import { rowName } from './table';
import type { Design } from './useDesign';

/** Which card of the table is on the screen. */
export function CardPager({ design: { data, row, setRow } }: { design: Design }) {
  const count = data.rows.length;
  if (!count) return null;
  return (
    <nav className="pager" aria-label={t('Pilih kartu')}>
      <IconButton
        icon={ChevronLeft}
        label={t('Kartu sebelumnya')}
        disabled={row === 0}
        onClick={() => setRow(row - 1)}
      />
      <span>
        {t('Kartu {n} dari {all}', { n: row + 1, all: count })}
        <b>{rowName(data, row)}</b>
      </span>
      <IconButton
        icon={ChevronRight}
        label={t('Kartu berikutnya')}
        disabled={row === count - 1}
        onClick={() => setRow(row + 1)}
      />
    </nav>
  );
}
