import { extent, TEST_BOX_MM, unitsOf } from '@jinka/core';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Group,
  MousePointerClick,
  Paperclip,
  RotateCw,
  Ungroup,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Calibration } from './Calibration';
import { ColorPanel } from './ColorPanel';
import { CARD_BLEED_MM, pageOf } from './card';
import { CheckField, LengthField, NumberField, SelectField } from './fields';
import { IconButton, shortcut } from './IconButton';
import { Info } from './Info';
import { locale, t } from './i18n';
import {
  type Change,
  changeKind,
  KINDS,
  MATERIALS,
  needsMirror,
  pressesFromLowest,
  RULER_END_MM,
  RULER_ZERO_MM,
  type Settings,
} from './settings';
import { format, formatLength } from './text';
import type { Design } from './useDesign';

interface InspectorProps {
  tab: 'object' | 'material' | 'machine';
  settings: Settings;
  onSettings: Change<Settings>;
  design: Design;
  /** Whether left on the screen is away from the start of the cut. */
  isFromFront: boolean;
  /** Room on the material, from the margin. A roll has no length. */
  within: { x: number; y: number; w: number; h: number | null };
  connected: boolean;
  /** On the ruler of the machine. */
  clamps: number[];
  /** One color is cut at a time, and arranged by itself. */
  isLayered: boolean;
  onArrange: (isFull: boolean) => void;
  /** Shown below the material. */
  children?: ReactNode;
  /** Shown below the calibration. */
  laser: ReactNode;
}

const QUARTERS = [0, 90, 180, 270];

/** Of a tilted object the place is rarely a round number. */
const hundredth = (mm: number) => Math.round(mm * 100) / 100;
const tenth = (mm: number) => Math.round(mm * 10) / 10;

const CUSTOM = 'Ukuran sendiri';

export function Inspector({
  tab,
  settings: s,
  onSettings: set,
  design,
  isFromFront,
  within,
  connected,
  clamps,
  isLayered,
  onArrange,
  children,
  laser,
}: InspectorProps) {
  const { chosen, selected: p, card } = design;
  const id = p?.id ?? 0;
  const all = chosen.length ? extent(chosen) : { x: 0, y: 0, w: 0, h: 0 };
  const units = unitsOf(chosen).length;
  /** The width or height of several objects together. */
  const resizeAll = (scale: number) =>
    design.resizeCorner(chosen, { x: 1, y: 1 }, scale, `size ${chosen.map((o) => o.id)}`);
  /** A card counts from its left upper corner. */
  const fromLeftTop = (side: 'across' | 'along', mm: number) => design.move(chosen, { [side]: mm });
  const align = (axis: 'x' | 'y', side: 'start' | 'center' | 'end') => {
    // Left and up are away from the start of the cut when seen from the front.
    const edge = side === 'center' ? 'center' : (side === 'start') === isFromFront ? 'max' : 'min';
    design.align(axis, edge, units > 1 ? all : { ...within, h: within.h ?? 0 });
  };
  const isRoll = units < 2 && within.h === null;
  const known = MATERIALS.find(
    ([, width, length]) =>
      s.materialWidth === width && (s.isSheet ? s.materialLength === length : length === undefined),
  );
  const kind = t(KINDS.find(([id]) => id === s.kind)?.[1] ?? 'Vinyl').toLowerCase();
  const size = (mm: number) => formatLength(mm, s.displayUnit);
  return (
    <>
      {tab === 'object' && !chosen.length && (
        <section className="nothing">
          <MousePointerClick size={28} strokeWidth={1.5} aria-hidden="true" />
          <p>{t('Tambahkan gambar atau teks, lalu atur ukuran dan posisinya di sini.')}</p>
        </section>
      )}
      {tab === 'object' && chosen.length > 0 && (
        <section>
          <div className="heading">
            <h2>{chosen.length > 1 ? t('{n} objek dipilih', { n: chosen.length }) : t('Rata dan grup')}</h2>
            <Info topic={t('Rata dan grup')}>
              <p>
                {t(
                  'Shift + klik untuk memilih beberapa objek, atau tarik kotak di area kosong. Saat tampilan diperbesar, tahan Shift sambil menarik.',
                )}
              </p>
              <p>
                {card
                  ? t(
                      'Satu objek atau satu grup diratakan terhadap garis aman kartu. Beberapa objek diratakan satu sama lain.',
                    )
                  : t(
                      'Satu objek atau satu grup diratakan terhadap bahan. Beberapa objek diratakan satu sama lain.',
                    )}
              </p>
              <p>
                {t(
                  'Grup bergerak dan disusun sebagai satu gambar. Klik dua kali, atau pilih lewat daftar, untuk mengubah satu objek di dalamnya.',
                )}
              </p>
            </Info>
          </div>
          <div className="aligns">
            <IconButton
              icon={AlignStartVertical}
              label={t('Rata kiri')}
              onClick={() => align('x', 'start')}
            />
            <IconButton
              icon={AlignCenterVertical}
              label={t('Rata tengah')}
              onClick={() => align('x', 'center')}
            />
            <IconButton icon={AlignEndVertical} label={t('Rata kanan')} onClick={() => align('x', 'end')} />
            <span className="divider" />
            <IconButton
              icon={AlignStartHorizontal}
              label={t('Rata atas')}
              disabled={isRoll}
              onClick={() => align('y', 'start')}
            />
            <IconButton
              icon={AlignCenterHorizontal}
              label={t('Rata tengah tegak')}
              disabled={isRoll}
              onClick={() => align('y', 'center')}
            />
            <IconButton
              icon={AlignEndHorizontal}
              label={t('Rata bawah')}
              disabled={isRoll}
              onClick={() => align('y', 'end')}
            />
          </div>
          {chosen.length > 1 && (
            <div className="pair">
              {units > 1 ? (
                <button type="button" title={shortcut('G')} onClick={design.group}>
                  <Group size={17} aria-hidden="true" />
                  {t('Jadikan grup')}
                </button>
              ) : (
                <button type="button" title={`⇧${shortcut('G')}`} onClick={design.ungroup}>
                  <Ungroup size={17} aria-hidden="true" />
                  {t('Pisahkan grup')}
                </button>
              )}
              <button type="button" onClick={design.turn}>
                <RotateCw size={17} aria-hidden="true" />
                {t('Putar 90°')}
              </button>
            </div>
          )}
        </section>
      )}
      {tab === 'object' && chosen.length > 0 && (
        <section>
          <div className="heading">
            <h2>{t('Ukuran dan posisi')}</h2>
            <Info topic={t('Ukuran')}>
              <p>
                {t(
                  'Berlaku untuk objek yang dipilih. Lebar dan tinggi dihitung sebelum objek diputar. Perbandingannya terkunci, kecuali untuk bentuk.',
                )}
              </p>
              <p>
                {t(
                  'Untuk memutar bebas, arahkan mouse sedikit di luar sudut objek sampai penunjuknya menjadi panah melengkung, lalu tarik. Tahan Shift untuk kelipatan 15°. Klik tombol panah bulat untuk memutar 90°.',
                )}
              </p>
              <p>
                {card
                  ? t('Posisi dihitung dari tepi kartu. Angka minus berarti objeknya melewati tepi.')
                  : t(
                      'Posisi dihitung dari pojok kanan depan bahan ke tepi objek. Objek juga bisa digeser langsung di pratinjau.',
                    )}
              </p>
            </Info>
          </div>
          <div className="grid">
            <LengthField
              unit={s.displayUnit}
              label={t('Lebar')}
              value={p ? p.width : tenth(all.w)}
              min={0.1}
              max={5000}
              onChange={(mm) => (p ? design.resize(id, 'width', mm) : resizeAll(mm / all.w))}
            />
            <LengthField
              unit={s.displayUnit}
              label={t('Tinggi')}
              value={p ? p.height : tenth(all.h)}
              min={0.1}
              max={5000}
              onChange={(mm) => (p ? design.resize(id, 'height', mm) : resizeAll(mm / all.h))}
            />
          </div>
          {card && p?.shape?.kind === 'box' && !p.photo && !p.fromData && (
            <button type="button" onClick={() => design.coverCard(id)}>
              {t('Penuhi kartu')}
            </button>
          )}
          {p?.shape && (
            <>
              <CheckField
                checked={p.shape.isLocked}
                onChange={(isLocked) => design.changeShape(id, { isLocked })}
              >
                {t('Kunci perbandingan lebar dan tinggi')}
              </CheckField>
              {p.shape.kind === 'box' && (
                <div className="grid">
                  <LengthField
                    unit={s.displayUnit}
                    label={t('Sudut bulat')}
                    value={p.shape.radius}
                    min={0}
                    max={5000}
                    onChange={(radius) => design.changeShape(id, { radius })}
                  />
                </div>
              )}
            </>
          )}
          {p && (
            <fieldset>
              <legend>{t('Putar')}</legend>
              <div className="segments">
                {QUARTERS.map((rotate) => (
                  <label key={rotate}>
                    <input
                      type="radio"
                      name="rotate"
                      checked={p.rotate === rotate}
                      onChange={() => design.setAngle(id, rotate)}
                    />
                    <span>{rotate}°</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {p && (
            <div className="grid">
              <NumberField
                label={t('Sudut')}
                unit="°"
                value={hundredth(p.rotate)}
                min={0}
                max={360}
                onChange={(degrees) => design.setAngle(id, degrees)}
              />
            </div>
          )}
          {card && (
            <div className="grid">
              <LengthField
                unit={s.displayUnit}
                label={t('Jarak dari kiri')}
                value={hundredth(pageOf(card).w - CARD_BLEED_MM - all.x - all.w)}
                min={-CARD_BLEED_MM}
                max={card.width}
                onChange={(mm) => fromLeftTop('across', pageOf(card).w - CARD_BLEED_MM - mm - all.w)}
              />
              <LengthField
                unit={s.displayUnit}
                label={t('Jarak dari atas')}
                value={hundredth(pageOf(card).h - CARD_BLEED_MM - all.y - all.h)}
                min={-CARD_BLEED_MM}
                max={card.height}
                onChange={(mm) => fromLeftTop('along', pageOf(card).h - CARD_BLEED_MM - mm - all.h)}
              />
            </div>
          )}
          {!card && (
            <div className="grid">
              <LengthField
                unit={s.displayUnit}
                label={t('Dari tepi kanan')}
                value={hundredth(s.margin + all.x)}
                min={s.margin}
                max={5000}
                onChange={(mm) => design.move(chosen, { across: mm - s.margin })}
              />
              <LengthField
                unit={s.displayUnit}
                label={t('Dari tepi depan')}
                value={hundredth(s.margin + all.y)}
                min={s.margin}
                max={5000}
                onChange={(mm) => design.move(chosen, { along: mm - s.margin })}
              />
            </div>
          )}
        </section>
      )}

      {tab === 'object' && chosen.length > 0 && <ColorPanel design={design} />}

      {tab === 'material' && (
        <>
          <section>
            <div className="heading">
              <h2>{t('Bahan')}</h2>
              <Info topic={t('Bahan')}>
                <p>
                  {t(
                    'Tepi kanan bahan dihitung dari awal potong. Geser pisau ke pojok kanan depan bahan, lalu klik “Mulai potong dari sini”.',
                  )}
                </p>
                <p>
                  {t(
                    'Origin di penggaris mesin tetap 9,5 cm, kecuali Origin ditekan saat pisau tidak di ujung kanan. Isi angka penggaris di posisi pisau itu.',
                  )}
                </p>
                <p>
                  {t(
                    'Saran letak klip menghindari 3 cm di sekitar angka 36,5 cm. Di sana ada celah roller, dan ujung roller di kedua sisinya halus. Lihat gambarnya di tampilan Mesin 3D.',
                  )}
                </p>
                <p>
                  {t(
                    'Untuk lembaran, sekitar 1,5 cm terakhir bisa sudah lepas dari roller saat dipotong. Bagian itu digelapkan di gambar, jadi biarkan kosong.',
                  )}
                </p>
              </Info>
            </div>
            <SelectField
              label={t('Jenis bahan')}
              value={s.kind}
              options={KINDS.map(([id, name]) => [id, t(name)] as const)}
              onChange={(kind) => set(changeKind(s, kind))}
            />
            <SelectField
              label={t('Ukuran bahan')}
              value={known?.[0] ?? CUSTOM}
              onChange={(name) => {
                const chosen = MATERIALS.find(([n]) => n === name);
                if (!chosen) return;
                const [, materialWidth, materialLength] = chosen;
                set({ materialWidth, isSheet: !!materialLength, ...(materialLength && { materialLength }) });
              }}
              options={[
                ...(known ? [] : [[CUSTOM, t(CUSTOM)] as const]),
                ...MATERIALS.map(([name, width, length]) =>
                  length
                    ? ([
                        name,
                        `${t(name)} (${size(width)} x ${size(length)} ${s.displayUnit})`,
                        t('Lembaran'),
                      ] as const)
                    : ([name, t(name), t('Gulungan')] as const),
                ),
              ]}
            />
            <div className="grid">
              <LengthField
                unit={s.displayUnit}
                label={t('Lebar bahan')}
                value={s.materialWidth}
                min={10}
                max={RULER_END_MM - RULER_ZERO_MM}
                onChange={(materialWidth) => set({ materialWidth })}
              />
              <LengthField
                unit={s.displayUnit}
                label={t('Jarak dari tepi bahan')}
                value={s.margin}
                min={0}
                max={500}
                onChange={(margin) => set({ margin })}
              />
            </div>
            <LengthField
              unit={s.displayUnit}
              label={t('Origin di penggaris mesin')}
              value={s.originRuler}
              min={RULER_ZERO_MM}
              max={RULER_END_MM - 10}
              onChange={(originRuler) => set({ originRuler })}
            />
            <CheckField checked={s.isSheet} onChange={(isSheet) => set({ isSheet })}>
              {t('Bahan lembaran, bukan gulungan')}
            </CheckField>
            {s.isSheet && (
              <LengthField
                unit={s.displayUnit}
                label={t('Panjang bahan')}
                value={s.materialLength}
                min={10}
                max={5000}
                onChange={(materialLength) => set({ materialLength })}
              />
            )}
            <p className="clamps">
              <Paperclip size={16} aria-hidden="true" />
              <span>
                {clamps.length
                  ? t('Taruh klip di angka {places} di penggaris mesin.', {
                      places: new Intl.ListFormat(locale()).format(
                        clamps.map((mm) => `${format(mm / 10)} cm`),
                      ),
                    })
                  : t('Bahan terlalu sempit untuk dijepit di sini. Geser menjauh dari angka 36,5 cm.')}
              </span>
            </p>
          </section>

          {children}

          <section>
            <div className="heading">
              <h2>{t('Susunan')}</h2>
              <Info topic={t('Susunan')}>
                <p>
                  {t(
                    'Jumlah menyalin seluruh desain. Salinan disusun dari kanan ke kiri, lalu pindah baris kalau lebar bahan tidak cukup.',
                  )}
                </p>
                <p>
                  {t(
                    'Susun hemat memindahkan objek, dan memutarnya 90° kalau perlu, supaya bahan yang terpakai paling pendek. Objek yang saling menumpuk dianggap satu gambar dan tetap bersama.',
                  )}
                </p>
                <p>{t('Penuhi lembar mengisi lembaran dengan salinan sebanyak yang muat.')}</p>
                <p>
                  {t(
                    'Kalau ada objek yang disembunyikan, keduanya menghindari tempatnya. Salinannya lalu menjadi objek sendiri.',
                  )}
                </p>
                <p>{t('Kotak weeding memudahkan mengupas sisa vinyl. Kotaknya dipotong paling akhir.')}</p>
                <p>
                  {t(
                    'Cermin membalik seluruh desain kiri-kanan. Nyalakan untuk polyflex, yang dipotong dari sisi belakang, dan untuk kertas transfer kain terang, yang ditempel dengan gambar menghadap ke bawah.',
                  )}
                </p>
              </Info>
            </div>
            <div className="grid">
              <NumberField
                label={t('Jumlah')}
                unit={t('buah')}
                value={design.copies}
                min={1}
                max={500}
                onChange={(copies) => design.setCopies(Math.floor(copies))}
              />
              <LengthField
                unit={s.displayUnit}
                label={t('Jarak antar-stiker')}
                value={s.gap}
                min={0}
                max={500}
                onChange={(gap) => set({ gap })}
              />
            </div>
            {isLayered ? (
              <p className="hint">{t('Setiap warna disusun otomatis, sehemat mungkin.')}</p>
            ) : (
              <div className="pair">
                <button type="button" disabled={!design.objects.length} onClick={() => onArrange(false)}>
                  {t('Susun hemat')}
                </button>
                <button
                  type="button"
                  disabled={!design.objects.length || !s.isSheet}
                  title={s.isSheet ? undefined : t('Hanya untuk bahan lembaran')}
                  onClick={() => onArrange(true)}
                >
                  {t('Penuhi lembar')}
                </button>
              </div>
            )}
            <CheckField checked={design.mirror} onChange={design.toggleMirror}>
              {needsMirror(s.kind)
                ? t('Cermin seluruh desain (wajib untuk bahan ini)')
                : t('Cermin seluruh desain')}
            </CheckField>
            <fieldset disabled={isLayered && design.layers.hasFrame}>
              <CheckField checked={s.weedBox} onChange={(weedBox) => set({ weedBox })}>
                {t('Kotak weeding di sekeliling desain')}
              </CheckField>
            </fieldset>
          </section>
        </>
      )}

      {tab === 'machine' && (
        <>
          <section>
            <div className="heading">
              <h2>{t('Pisau')}</h2>
              <Info topic={t('Pisau')}>
                <p>
                  {t(
                    'Offset adalah jarak ujung pisau dari porosnya. Kalau sudut hasil potong membulat atau berekor, sesuaikan angka ini.',
                  )}
                </p>
                <p>
                  {t('Overcut melebihkan potongan melewati titik awal, supaya bentuk benar-benar menutup.')}
                </p>
                <p>{t('Untuk pulpen, isi keduanya 0.')}</p>
                <p>
                  {t(
                    'Potong 2 kali melewati setiap garis dua kali, untuk bahan yang tidak tembus sekali potong. Waktunya juga dua kali. Coba dulu dengan Tes huruf F, supaya alasnya tidak ikut terpotong.',
                  )}
                </p>
                <p>
                  {t(
                    'Kecepatan dan tekanan panel hanya catatan, tidak dikirim ke mesin. Semua angka di bagian ini diingat untuk tiap jenis bahan.',
                  )}
                </p>
                <p>
                  {t(
                    'Angka di panel bukan kecepatan sebenarnya. Klik Tes kotak 15 cm, ukur waktu satu sisinya dengan stopwatch, lalu isi di sini. App memakainya untuk memperkirakan waktu dan mengatur pengiriman. Ukur lagi kalau kecepatan di panel diganti.',
                  )}
                </p>
              </Info>
            </div>
            <div className="grid">
              <NumberField
                label={t('Kecepatan di panel')}
                unit="mm/s"
                value={s.panelSpeed}
                min={5}
                max={800}
                onChange={(panelSpeed) => set({ panelSpeed })}
              />
              <NumberField
                label={t('Tekanan di panel')}
                unit="gram"
                value={s.panelForce}
                min={0}
                max={1000}
                onChange={(panelForce) => set({ panelForce })}
              />
            </div>
            <p className="hint">
              {s.panelForce
                ? t('Samakan panel mesin dengan angka ini sebelum memotong {kind}.', { kind })
                : t('Belum ada catatan tekanan untuk {kind}. Isi setelah tes potongnya berhasil.', { kind })}
            </p>
            <NumberField
              label={t('Waktu satu sisi 15 cm')}
              unit={t('detik')}
              value={Math.round((TEST_BOX_MM / s.bladeSpeed) * 100) / 100}
              min={0.2}
              max={30}
              step={0.1}
              onChange={(seconds) => set({ bladeSpeed: TEST_BOX_MM / seconds })}
            />
            <p className="hint">
              {t('Kecepatan sebenarnya sekitar {speed} mm/s.', { speed: format(s.bladeSpeed, 0) })}
            </p>
            <div className="grid">
              <NumberField
                label={t('Offset pisau')}
                unit="mm"
                value={s.offset}
                min={0}
                max={2}
                step={0.05}
                onChange={(offset) => set({ offset })}
              />
              <NumberField
                label={t('Overcut')}
                unit="mm"
                value={s.overcut}
                min={0}
                max={10}
                step={0.1}
                onChange={(overcut) => set({ overcut })}
              />
            </div>
            <CheckField checked={s.twice} onChange={(twice) => set({ twice })}>
              {t('Potong 2 kali')}
            </CheckField>
            <details>
              <summary>{t('Layar panel tidak terbaca?')}</summary>
              <ul className="steps">
                <li>
                  {t('Kecepatan {value}: tekan V- sampai pasti mentok, lalu V+ {n} kali.', {
                    value: s.panelSpeed,
                    n: pressesFromLowest(s.panelSpeed),
                  })}
                </li>
                <li>
                  {s.panelForce
                    ? t('Tekanan {value}: tekan F- sampai pasti mentok, lalu F+ {n} kali.', {
                        value: s.panelForce,
                        n: pressesFromLowest(s.panelForce),
                      })
                    : t('Isi Tekanan di panel dulu untuk melihat hitungan tombol F.')}
                </li>
              </ul>
              <p className="hint">
                {t(
                  'Hanya di tampilan biasa. Di menu Setup, tombol V bisa mengubah ukuran potong. Kalau ragu, matikan dan nyalakan lagi mesinnya: kecepatan dan tekanan tetap tersimpan.',
                )}
              </p>
            </details>
          </section>

          <section>
            <Calibration settings={s} onSettings={set} />
          </section>
          {laser}

          <section>
            <details>
              <summary>{t('Pengaturan mesin')}</summary>
              <fieldset disabled={connected}>
                <div className="grid">
                  <SelectField
                    label={t('Koneksi')}
                    value={s.link}
                    onChange={(link) => set({ link })}
                    options={[
                      ['usb', t('USB langsung')],
                      ['serial', t('Port serial')],
                      ['simulator', t('Simulasi (tanpa mesin)')],
                    ]}
                  />
                  <SelectField
                    label={t('Bahasa perintah')}
                    value={s.language}
                    onChange={(language) => set({ language })}
                    options={[
                      ['hpgl', 'HPGL'],
                      ['dmpl', t('DMPL (cadangan)')],
                    ]}
                  />
                  <SelectField
                    label="Baud rate"
                    value={s.baudRate}
                    onChange={(baudRate) => set({ baudRate })}
                    options={[9600, 19200, 38400, 57600, 115200].map((b) => [b, String(b)] as const)}
                  />
                  <SelectField
                    label="Flow control"
                    value={s.flowControl}
                    onChange={(flowControl) => set({ flowControl })}
                    options={[
                      ['hardware', 'Hardware (RTS/CTS)'],
                      ['none', t('Tidak ada')],
                    ]}
                  />
                  <SelectField
                    label={t('Arah gulungan')}
                    value={s.feedAxis}
                    onChange={(feedAxis) => set({ feedAxis })}
                    options={[
                      ['x', t('Sumbu X (terbukti)')],
                      ['y', t('Sumbu Y (belum dites)')],
                    ]}
                  />
                  <div className="field">
                    <label htmlFor="init">{t('Perintah awal')}</label>
                    <input
                      id="init"
                      type="text"
                      value={s.init}
                      onChange={(e) => set({ init: e.target.value })}
                    />
                  </div>
                </div>
                <CheckField checked={s.serialSignal} onChange={(serialSignal) => set({ serialSignal })}>
                  {t('USB: kirim sinyal aktivasi serial saat terhubung')}
                </CheckField>
                {connected && (
                  <p className="hint">{t('Putuskan mesin untuk mengubah pengaturan di atas.')}</p>
                )}
              </fieldset>
              <div className="grid">
                <NumberField
                  label={t('Batas data di mesin')}
                  unit="byte"
                  value={s.maxAhead}
                  min={128}
                  max={65536}
                  step={128}
                  onChange={(maxAhead) => set({ maxAhead })}
                />
                <NumberField
                  label={t('Unit per mm, sumbu X')}
                  value={s.unitX}
                  min={1}
                  max={1000}
                  step={0.01}
                  onChange={(unitX) => set({ unitX })}
                />
                <NumberField
                  label={t('Unit per mm, sumbu Y')}
                  value={s.unitY}
                  min={1}
                  max={1000}
                  step={0.01}
                  onChange={(unitY) => set({ unitY })}
                />
              </div>
              <p className="hint">
                {t(
                  'Unit per mm menentukan ukuran hasil potong. Pakai kalibrasi di atas untuk menghitungnya.',
                )}
              </p>
              <CheckField checked={s.controlOn} onChange={(controlOn) => set({ controlOn })}>
                {t('Atur kecepatan dan tekanan dari sini')}
              </CheckField>
              {s.controlOn && (
                <div className="grid">
                  <NumberField
                    label={t('Kecepatan')}
                    unit="mm/s"
                    value={s.speed}
                    min={10}
                    max={800}
                    step={10}
                    onChange={(speed) => set({ speed })}
                  />
                  <NumberField
                    label={t('Tekanan')}
                    unit="gram"
                    value={s.force}
                    min={10}
                    max={500}
                    step={5}
                    onChange={(force) => set({ force })}
                  />
                  <SelectField
                    label={t('Satuan kecepatan mesin')}
                    value={s.speedUnit}
                    onChange={(speedUnit) => set({ speedUnit })}
                    options={[
                      [1, 'mm/s'],
                      [10, 'cm/s'],
                    ]}
                  />
                </div>
              )}
              <p className="hint">
                {!s.controlOn
                  ? t('Kecepatan dan tekanan mengikuti panel mesin.')
                  : s.language === 'dmpl'
                    ? t('Hanya berlaku untuk HPGL. Sekarang mesin mengikuti panel.')
                    : t(
                        'Jinka Pro 721 mengabaikan angka ini: kecepatan dan tekanannya hanya diatur di panel. Mesin lain mungkin memakainya, jadi mulai dari tekanan rendah.',
                      )}
              </p>
              <CheckField checked={s.pacing} onChange={(pacing) => set({ pacing })}>
                {t('Kirim bertahap mengikuti kecepatan mesin')}
              </CheckField>
              <CheckField checked={s.frontView} onChange={(frontView) => set({ frontView })}>
                {t('Tampilkan seperti dilihat dari depan mesin')}
              </CheckField>
            </details>
          </section>
        </>
      )}
    </>
  );
}
