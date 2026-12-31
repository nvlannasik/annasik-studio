import {
  ClipboardPaste,
  FileSpreadsheet,
  ImageOff,
  Images,
  Plus,
  Trash2,
  UserRoundCheck,
  X,
} from 'lucide-react';
import { type ClipboardEvent, type KeyboardEvent, useRef, useState } from 'react';
import { NumberField, SelectField } from './fields';
import { IconButton } from './IconButton';
import { Info } from './Info';
import { t } from './i18n';
import { shrinkPhoto } from './pictures';
import {
  addRows,
  cleanName,
  columnsOf,
  fieldsOf,
  hasHeader,
  MOST_ROWS,
  matchPhotos,
  NO_DATA,
  putCells,
  readTable,
  removeColumn,
  rowName,
} from './table';
import { type Design, templatesOf } from './useDesign';

interface DataPanelProps {
  design: Design;
  onSay: (text: string, bad?: boolean) => void;
  onError: (e: unknown) => void;
  onAddText: (words: string) => void;
  onAddPhotoFrame: () => void;
  /** Photos that nobody was found for. */
  left: File[];
  onLeft: (files: File[]) => void;
}

const IMAGES = '.png,.jpg,.jpeg,.webp';
const bytesOf = async (file: File) => new Uint8Array(await file.arrayBuffer());
/** Excel in Indonesia still writes some CSV files the old way. */
function textOf(data: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    return new TextDecoder('windows-1252').decode(data);
  }
}

/** The table that fills the cards: one row for each. */
export function DataPanel({
  design,
  onSay,
  onError,
  onAddText,
  onAddPhotoFrame,
  left,
  onLeft,
}: DataPanelProps) {
  const { data, columns, row: current, setRow, all, changeData } = design;
  const { rows } = data;
  const [isBusy, setIsBusy] = useState(false);
  const table = useRef<HTMLTableElement>(null);
  const csv = useRef<HTMLInputElement>(null);
  const many = useRef<HTMLInputElement>(null);
  const one = useRef<HTMLInputElement>(null);

  const used = fieldsOf(templatesOf(all));
  const inUse = (name: string) => used.some((field) => field.toLowerCase() === name.trim().toLowerCase());
  const unused = data.columns.filter((name) => !inUse(name));
  const hasFrame = all.some((o) => o.fromData);
  const hasPhotos = rows.some((r) => r.photo);
  const nameAt = (i: number) => rowName(data, i) || t('Kartu {n}', { n: i + 1 });

  /** `at` is the cell that it is pasted in. A table with names above it is always added. */
  function insert(cells: string[][], at?: { row: number; column: number }) {
    if (!cells.length) return onSay(t('Tidak ada data yang bisa dibaca di sana.'), true);
    const isOver = at && !hasHeader(cells, columns);
    const result = isOver
      ? { data: putCells(data, columns, cells, at), added: 0, known: 0 }
      : addRows(data, cells, columns);
    if (result.data.rows.length > MOST_ROWS)
      return onSay(t('Paling banyak {n} kartu dalam satu tabel.', { n: MOST_ROWS }), true);
    changeData(() => result.data);
    if (isOver) return;
    setRow(rows.length && result.added ? result.data.rows.length - result.added : 0);
    onSay(
      [
        t('{n} baris ditambahkan.', { n: result.added }),
        result.known > 0 && t('{n} baris sudah ada, jadi dilewati.', { n: result.known }),
      ]
        .filter(Boolean)
        .join(' '),
    );
  }
  function onPaste(e: ClipboardEvent) {
    const text = e.clipboardData.getData('text/plain');
    // One word goes where the cursor is, as everywhere else.
    if (!/[\t\r\n]/.test(text.trim())) return;
    e.preventDefault();
    const { row, column } = (e.target as HTMLElement).dataset;
    insert(readTable(text), row && column ? { row: Number(row), column: Number(column) } : undefined);
  }
  async function pasteFromClipboard() {
    try {
      insert(readTable(await navigator.clipboard.readText()));
    } catch {
      onSay(
        t('Browser tidak mengizinkan membaca salinan. Klik satu sel di tabel, lalu tempel di sana.'),
        true,
      );
    }
  }
  /** Down a column with Enter, as in a spreadsheet. Below the last row a new one is made. */
  function onEnter(e: KeyboardEvent<HTMLInputElement>, i: number, column: number) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    if (i === rows.length - 1) addRow();
    requestAnimationFrame(() =>
      table.current
        ?.querySelector<HTMLInputElement>(`[data-row="${i + 1}"][data-column="${column}"]`)
        ?.focus(),
    );
  }
  function addRow() {
    if (rows.length >= MOST_ROWS)
      return onSay(t('Paling banyak {n} kartu dalam satu tabel.', { n: MOST_ROWS }), true);
    const names = columns.length ? columns : [t('nama')];
    changeData((d) => putCells(d, names, [names.map(() => '')], { row: d.rows.length, column: 0 }));
    setRow(rows.length);
  }

  async function setPhotos(pairs: [file: File, row: number][]) {
    setIsBusy(true);
    try {
      const photos = new Map<number, Awaited<ReturnType<typeof shrinkPhoto>>>();
      const failed: string[] = [];
      // One after the other, because photos from a camera are large while they are read.
      for (const [i, [file, row]] of pairs.entries()) {
        onSay(t('Membaca foto {n} dari {all}…', { n: i + 1, all: pairs.length }));
        try {
          photos.set(row, await shrinkPhoto(await bytesOf(file)));
        } catch {
          failed.push(file.name);
        }
      }
      if (photos.size)
        changeData((d) => ({
          ...d,
          rows: d.rows.map((r, i) => (photos.has(i) ? { ...r, photo: photos.get(i)! } : r)),
        }));
      if (failed.length)
        onSay(t('Gambar ini tidak bisa dibaca: {names}.', { names: failed.join(', ') }), true);
      else onSay(t('{n} foto dipasang.', { n: photos.size }));
    } catch (e) {
      onError(e);
    }
    setIsBusy(false);
  }
  function addPhotos(files: File[]) {
    if (!files.length) return;
    const { found, left: others } = matchPhotos(
      files.map((file) => file.name),
      data,
    );
    onLeft(files.filter((file) => others.includes(file.name)));
    if (found.length) setPhotos(found.map(([file, row]) => [files[file]!, row]));
    else onSay(t('Tidak ada nama file yang cocok dengan tabel. Pasangkan fotonya di bawah.'), true);
  }

  return (
    <div className="data" inert={isBusy} onPaste={onPaste}>
      <section>
        <div className="heading">
          <h2>{t('Tabel data')}</h2>
          <Info topic={t('Tabel data')}>
            <p>
              {t(
                'Satu baris menjadi satu kartu. Tulis nama kolom di antara kurung kurawal di teks atau kode QR, misalnya {example}, dan isinya diganti untuk setiap kartu.',
                { example: `{${t('nama')}}` },
              )}
            </p>
            <p>
              {t(
                'Salin tabel dari Excel atau Google Sheets, lalu tempel. Kalau baris pertamanya berisi nama kolom, baris itu menjadi judul. Baris yang sudah ada dilewati, jadi daftar yang bertambah panjang boleh ditempel lagi.',
              )}
            </p>
            <p>
              {t(
                'Foto dicocokkan dengan nama filenya: sama dengan isi kolom foto, atau dengan nama orangnya, misalnya Budi Santoso.jpg.',
              )}
            </p>
            <p>
              {t('Datanya tetap di komputer ini. Data hanya ikut di file proyek yang kamu simpan sendiri.')}
            </p>
          </Info>
        </div>
        <div className="pair">
          <button type="button" onClick={pasteFromClipboard}>
            <ClipboardPaste size={17} aria-hidden="true" />
            {t('Tempel tabel')}
          </button>
          <button type="button" onClick={() => csv.current?.click()}>
            <FileSpreadsheet size={17} aria-hidden="true" />
            {t('Buka CSV')}
          </button>
          <button type="button" onClick={addRow}>
            <Plus size={17} aria-hidden="true" />
            {t('Tambah baris')}
          </button>
          <button type="button" disabled={!rows.length} onClick={() => many.current?.click()}>
            <Images size={17} aria-hidden="true" />
            {t('Pilih foto')}
          </button>
        </div>
        <input
          ref={csv}
          data-testid="csv-file"
          type="file"
          accept=".csv,.tsv,.txt"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) insert(readTable(textOf(await bytesOf(file))));
          }}
        />
        <input
          ref={many}
          data-testid="photo-files"
          type="file"
          accept={IMAGES}
          multiple
          hidden
          onChange={(e) => {
            addPhotos([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
        <input
          ref={one}
          data-testid="row-photo-file"
          type="file"
          accept={IMAGES}
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) setPhotos([[file, current]]);
            e.target.value = '';
          }}
        />
        {!rows.length && (
          <p className="hint">{t('Belum ada data. Tanpa tabel, proyek ini berisi satu kartu.')}</p>
        )}
        {rows.length > 0 && (
          <div className="sheet">
            <table ref={table}>
              <thead>
                <tr>
                  <th aria-label={t('Nomor')} />
                  <th aria-label={t('Foto')} />
                  {columns.map((name) => (
                    <th key={name}>
                      <ColumnName
                        name={name}
                        others={columns.filter((other) => other !== name)}
                        onRename={(to) => design.renameColumn(name, to)}
                        onRemove={
                          inUse(name)
                            ? undefined
                            : () => changeData((d) => removeColumn(d, d.columns.indexOf(name)))
                        }
                      />
                    </th>
                  ))}
                  <th aria-label={t('Hapus')} />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a row has nothing else that stays the same.
                  <tr key={i} data-selected={i === current} onFocus={() => setRow(i)}>
                    <td>
                      <button
                        type="button"
                        aria-label={t('Buka kartu {n}', { n: i + 1 })}
                        aria-pressed={i === current}
                        onClick={() => setRow(i)}
                      >
                        {i + 1}
                      </button>
                    </td>
                    <td data-missing={!r.photo && hasFrame}>
                      <IconButton
                        icon={r.photo ? UserRoundCheck : ImageOff}
                        label={
                          r.photo
                            ? t('Ganti foto {name}', { name: nameAt(i) })
                            : t('Pilih foto {name}', { name: nameAt(i) })
                        }
                        onClick={() => {
                          setRow(i);
                          one.current?.click();
                        }}
                      />
                    </td>
                    {columns.map((name, column) => (
                      <td key={name}>
                        <input
                          type="text"
                          aria-label={`${name} ${i + 1}`}
                          data-row={i}
                          data-column={column}
                          autoComplete="off"
                          spellCheck={false}
                          value={r.cells[column] ?? ''}
                          onChange={(e) => {
                            const cells = [[e.target.value]];
                            changeData(
                              (d) => putCells(d, columns, cells, { row: i, column }),
                              `cell ${i} ${column}`,
                            );
                          }}
                          onKeyDown={(e) => onEnter(e, i, column)}
                        />
                      </td>
                    ))}
                    <td>
                      <IconButton
                        icon={Trash2}
                        label={t('Hapus baris {n}', { n: i + 1 })}
                        onClick={() =>
                          changeData((d) => ({ ...d, rows: d.rows.filter((_, at) => at !== i) }))
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {left.length > 0 && (
          <div className="note unmatched">
            <p>{t('{n} foto belum jelas milik siapa:', { n: left.length })}</p>
            {left.map((file) => (
              <div key={file.name}>
                <SelectField
                  label={file.name}
                  value={-1}
                  onChange={(row) => {
                    onLeft(left.filter((other) => other !== file));
                    setPhotos([[file, row]]);
                  }}
                  options={[
                    [-1, t('Pilih orangnya')],
                    ...rows.map((_, i) => [i, `${i + 1}. ${nameAt(i)}`] as const),
                  ]}
                />
                <IconButton
                  icon={X}
                  label={t('Abaikan {name}', { name: file.name })}
                  onClick={() => onLeft(left.filter((other) => other !== file))}
                />
              </div>
            ))}
          </div>
        )}
      </section>
      {rows.length > 0 && (unused.length > 0 || (hasPhotos && !hasFrame)) && (
        <section>
          <h2>{t('Belum ada di kartu')}</h2>
          <p className="hint">{t('Klik untuk menambahkannya ke kartu.')}</p>
          <div className="chips">
            {unused.map((name) => (
              <button key={name} type="button" onClick={() => onAddText(`{${name}}`)}>
                {`{${name}}`}
              </button>
            ))}
            {hasPhotos && !hasFrame && (
              <button type="button" onClick={onAddPhotoFrame}>
                <Images size={15} aria-hidden="true" />
                {t('Foto')}
              </button>
            )}
          </div>
        </section>
      )}
      {inUse('no') && columnsOf(data, []).every((name) => name.toLowerCase() !== 'no') && (
        <section>
          <h2>{t('Nomor urut')}</h2>
          <div className="grid">
            <NumberField
              label={t('Nomor pertama')}
              value={data.firstNumber}
              min={0}
              max={1e6}
              onChange={(n) => changeData((d) => ({ ...d, firstNumber: Math.round(n) }), 'first number')}
            />
            <NumberField
              label={t('Jumlah digit')}
              value={data.digits}
              min={1}
              max={8}
              onChange={(n) => changeData((d) => ({ ...d, digits: Math.round(n) }), 'digits')}
            />
          </div>
        </section>
      )}
      {rows.length > 0 && (
        <section>
          <button
            type="button"
            onClick={() => {
              changeData((d) => ({ ...d, columns: NO_DATA.columns, rows: NO_DATA.rows }));
              onLeft([]);
              onSay(t('Tabel dikosongkan. Klik Urungkan untuk mengembalikannya.'));
            }}
          >
            <Trash2 size={17} aria-hidden="true" />
            {t('Kosongkan tabel')}
          </button>
        </section>
      )}
    </div>
  );
}

interface ColumnNameProps {
  name: string;
  others: string[];
  onRename: (to: string) => void;
  /** Absent as long as the card asks for it, because then it would come back at once. */
  onRemove: (() => void) | undefined;
}
/** Only changes the name when it is done, because the card uses it. */
function ColumnName({ name, others, onRename, onRemove }: ColumnNameProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const done = () => {
    const to = cleanName(draft ?? name);
    setDraft(null);
    if (to && to !== name && others.every((other) => other.toLowerCase() !== to.toLowerCase())) onRename(to);
  };
  return (
    <div>
      <input
        type="text"
        aria-label={t('Nama kolom {name}', { name })}
        value={draft ?? name}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={done}
        onKeyDown={(e) => e.key === 'Enter' && done()}
      />
      {onRemove && <IconButton icon={X} label={t('Hapus kolom {name}', { name })} onClick={onRemove} />}
    </div>
  );
}
