import { costOf } from './cost';
import { NumberField } from './fields';
import { Info } from './Info';
import type { Text } from './i18n';
import { t } from './i18n';
import type { Change, Settings } from './settings';
import { format } from './text';

interface CostPanelProps {
  settings: Settings;
  onSettings: Change<Settings>;
  /** What is cut from each material, with its length along the feed in mm and as a text. */
  materials: { name: string; fill?: string | undefined; mm: number; length: string }[];
  /** How often the design is cut. */
  copies: number;
  /** Finished items in one design. */
  pieces: number;
  onPieces: (pieces: number) => void;
}

/** With cents only where they matter. */
const money = (n: number) => t('Rp {n}', { n: format(n, n < 1000 ? 2 : 0) });
const MOST = 1e9;

export function CostPanel({
  settings: s,
  onSettings: set,
  materials,
  copies,
  pieces,
  onPieces,
}: CostPanelProps) {
  const count = copies * pieces;
  const cost = costOf(
    materials.map((m) => m.mm),
    count,
    {
      perMm: s.isSheet ? s.sheetPrice / s.materialLength : s.rollPrice / 1000,
      item: s.itemPrice,
      other: s.otherPrice,
      profit: s.profit,
    },
  );
  const field = (label: Text, key: 'rollPrice' | 'sheetPrice' | 'itemPrice' | 'otherPrice') => (
    <NumberField
      label={t(label)}
      unit={t('Rp')}
      value={s[key]}
      min={0}
      max={MOST}
      step={500}
      onChange={(price) => set({ [key]: price })}
    />
  );
  return (
    <section>
      <details>
        <summary>{t('Biaya dan harga jual')}</summary>
        <div className="grid">
          {s.isSheet
            ? field('Harga bahan per lembar', 'sheetPrice')
            : field('Harga bahan per meter', 'rollPrice')}
          {field('Barang polos per buah', 'itemPrice')}
          {field('Ongkos lain per buah', 'otherPrice')}
          <NumberField
            label={t('Untung')}
            unit="%"
            value={s.profit}
            min={0}
            max={1000}
            step={5}
            onChange={(profit) => set({ profit })}
          />
          <NumberField
            label={t('Isi satu desain')}
            unit={t('buah')}
            value={pieces}
            min={1}
            max={500}
            onChange={(n) => onPieces(Math.floor(n))}
          />
          <Info topic={t('Biaya dan harga jual')}>
            <p>
              {t(
                'Bahan dihitung dari panjang yang terpakai, selebar bahannya. Sisa yang dibuang belum termasuk. Harga bahan diingat untuk tiap jenis bahan.',
              )}
            </p>
            <p>{t('Barang polos adalah kaos atau barang yang ditempeli. Isi 0 untuk stiker saja.')}</p>
            <p>{t('Ongkos lain misalnya kerja, tinta, dan listrik.')}</p>
            <p>
              {t(
                'Isi satu desain adalah jumlah kaos atau stiker jadi di dalamnya. Dikalikan dengan Jumlah di Susunan.',
              )}
            </p>
          </Info>
        </div>
        {materials.length > 0 ? (
          <table className="cost">
            <caption>{t('Untuk {n} buah', { n: count })}</caption>
            <tbody>
              {materials.map((m, i) => (
                <tr key={m.fill ?? m.name}>
                  <th scope="row">
                    {m.fill && <span className="swatch" style={{ background: m.fill }} />}
                    {m.name}
                  </th>
                  <td>{m.length}</td>
                  <td>{money(cost.materials[i]!)}</td>
                </tr>
              ))}
              {cost.items > 0 && (
                <tr>
                  <th scope="row">{t('Barang polos')}</th>
                  <td>{count}</td>
                  <td>{money(cost.items)}</td>
                </tr>
              )}
              {cost.others > 0 && (
                <tr>
                  <th scope="row">{t('Ongkos lain')}</th>
                  <td>{count}</td>
                  <td>{money(cost.others)}</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2}>
                  {t('Modal seluruhnya')}
                </th>
                <td>{money(cost.total)}</td>
              </tr>
              <tr>
                <th scope="row" colSpan={2}>
                  {t('Modal per buah')}
                </th>
                <td>{money(cost.each)}</td>
              </tr>
              <tr className="price">
                <th scope="row" colSpan={2}>
                  {t('Harga jual per buah')}
                </th>
                <td>{money(cost.price)}</td>
              </tr>
            </tfoot>
          </table>
        ) : (
          <p className="hint">{t('Belum ada garis yang akan dipotong.')}</p>
        )}
      </details>
    </section>
  );
}
