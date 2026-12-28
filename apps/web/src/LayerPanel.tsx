import { MAX_LAYERS } from '@jinka/core';
import { ArrowDown, ArrowUp, Ban, Merge, Scissors, X } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useEffect, useRef } from 'react';
import { colorName } from './colors';
import { CheckField, NumberField } from './fields';
import { IconButton } from './IconButton';
import { Info } from './Info';
import { t } from './i18n';
import type { ColorLayers } from './layers';
import type { Design, DesignObject } from './useDesign';

interface LayerPanelProps {
  design: Design;
  onSplit: (isOn: boolean) => void;
  result: ColorLayers;
  /** Its color. */
  chosen: string | undefined;
  onChoose: (color: string) => void;
  /** What there is to know about a layer, such as how much material it takes. */
  describe: (layer: DesignObject) => string;
  /** Objects that cannot be split, because they have no color. */
  unpainted: string | undefined;
}

export function LayerPanel(p: LayerPanelProps) {
  const { layers: spec, changeLayers } = p.design;
  const { all, colors, layers, picture, isBusy } = p.result;
  const kept = colors.filter((color) => !spec.skipped.includes(color));
  const skipped = colors.filter((color) => spec.skipped.includes(color));
  const nameOf = (color: string) => t(colorName(color));
  /** Two colors may have the same name. */
  const layerName = (i: number, color: string) => `${i + 1} (${nameOf(color)})`;

  /** Only while the design still has both, like the layers themselves. */
  const joinedIn = (into: string) =>
    spec.joined.filter((pair) => pair.into === into && all.includes(pair.color)).map((pair) => pair.color);

  function move(color: string, by: 1 | -1) {
    // Past the next one that is cut: the others have no place that can be seen.
    const other = kept[kept.indexOf(color) + by]!;
    const order = colors.map((c) => (c === color ? other : c === other ? color : c));
    // What is joined comes along, so it has a place when it is taken apart.
    changeLayers({ order: order.flatMap((c) => [c, ...joinedIn(c)]) });
  }
  function join(color: string, into: string) {
    const others = spec.joined.map((pair) => (pair.into === color ? { ...pair, into } : pair));
    changeLayers({ joined: [...others.filter((pair) => pair.color !== color), { color, into }] });
    p.onChoose(into);
  }

  return (
    <section>
      <div className="heading">
        <h2>{t('Lapisan warna')}</h2>
        <Info topic={t('Lapisan warna')}>
          <p>
            {t(
              'Satu lembar polyflex hanya punya satu warna. App memecah desain menjadi satu potongan per warna. Pilih satu warna, pasang polyflexnya, potong, lalu lanjut ke warna berikutnya.',
            )}
          </p>
          <p>
            {t(
              'Warna diletakkan bersebelahan supaya tidak tebal. Tumpukan adalah seberapa jauh warna bawah masuk ke bawah warna di atasnya, supaya tidak ada celah kalau letaknya meleset sedikit.',
            )}
          </p>
          <p>
            {t(
              'Press sesuai urutan di daftar: nomor 1 paling dulu, langsung di kaos. Warna terang di bawah membuat sambungannya tidak terlihat.',
            )}
          </p>
          <p>
            {t(
              'Bingkai pelurus memotong kotak yang sama di sekeliling setiap warna. Gunting plastiknya mengikuti kotak itu, lalu luruskan sudutnya di kaos. Lebih mudah pas, tetapi lebih boros bahan.',
            )}
          </p>
          <p>
            {t(
              'Kalau dua warna akan dipotong dari polyflex yang sama, gabungkan salah satunya ke yang lain. Keduanya lalu menjadi satu lapisan dan cukup dipotong sekali.',
            )}
          </p>
          <p>
            {t('Foto dan gradasi menjadi beberapa warna rata. Kurangi jumlah warnanya kalau terlalu banyak.')}
          </p>
        </Info>
      </div>
      <CheckField checked={spec.isOn} onChange={p.onSplit}>
        {t('Pecah desain per warna')}
      </CheckField>
      {spec.isOn && (
        <>
          <div className="grid">
            <NumberField
              label={t('Jumlah warna')}
              unit={t('warna')}
              value={spec.count || Math.max(1, all.length)}
              min={1}
              max={MAX_LAYERS}
              onChange={(count) => changeLayers({ count: Math.round(count) })}
            />
            <NumberField
              label={t('Tumpukan')}
              unit="mm"
              value={spec.overlap}
              min={0}
              max={3}
              step={0.1}
              onChange={(overlap) => changeLayers({ overlap })}
            />
          </div>
          <CheckField checked={spec.hasFrame} onChange={(hasFrame) => changeLayers({ hasFrame })}>
            {t('Bingkai pelurus')}
          </CheckField>
          {picture && colors.length > 0 && (
            <Colors picture={picture} skipped={spec.skipped} chosen={p.chosen} />
          )}
          {!isBusy && !colors.length && (
            <p className="hint">{t('Beri warna pada objek di tab Objek, atau tambahkan gambar.')}</p>
          )}
          {p.unpainted && (
            <p className="hint">
              {t('{name} belum diberi warna, jadi tidak masuk ke lapisan mana pun.', { name: p.unpainted })}
            </p>
          )}
          <div role="radiogroup" aria-label={t('Lapisan warna')} aria-busy={isBusy}>
            <ol className="color-layers">
              {kept.map((color, i) => {
                const layer = layers?.find((l) => l.fill === color);
                return (
                  <li key={color} data-selected={color === p.chosen}>
                    <label>
                      <input
                        type="radio"
                        name="layer"
                        checked={color === p.chosen}
                        onChange={() => p.onChoose(color)}
                      />
                      <span className="swatch" style={{ background: color }} />
                      <span className="name">
                        {i + 1}. {nameOf(color)}
                      </span>
                      <span className="type">
                        {layer
                          ? p.describe(layer)
                          : isBusy
                            ? t('Menghitung…')
                            : t('Terlalu kecil untuk dipotong')}
                      </span>
                    </label>
                    <IconButton
                      icon={ArrowUp}
                      label={t('Naikkan {name}', { name: layerName(i, color) })}
                      disabled={i === 0}
                      onClick={() => move(color, -1)}
                    />
                    <IconButton
                      icon={ArrowDown}
                      label={t('Turunkan {name}', { name: layerName(i, color) })}
                      disabled={i === kept.length - 1}
                      onClick={() => move(color, 1)}
                    />
                    <DropdownMenu.Root>
                      <DropdownMenu.Trigger asChild>
                        <button
                          type="button"
                          className="icon"
                          disabled={kept.length < 2}
                          aria-label={t('Gabungkan {name}', { name: layerName(i, color) })}
                          title={t('Gabungkan {name}', { name: layerName(i, color) })}
                        >
                          <Merge size={18} aria-hidden="true" />
                        </button>
                      </DropdownMenu.Trigger>
                      <DropdownMenu.Portal>
                        <DropdownMenu.Content className="menu" sideOffset={6} align="end">
                          <DropdownMenu.Label className="hint">
                            {t('Potong bersama lapisan:')}
                          </DropdownMenu.Label>
                          {kept.map(
                            (into, k) =>
                              into !== color && (
                                <DropdownMenu.Item key={into} onSelect={() => join(color, into)}>
                                  <span className="swatch" style={{ background: into }} />
                                  {layerName(k, into)}
                                </DropdownMenu.Item>
                              ),
                          )}
                        </DropdownMenu.Content>
                      </DropdownMenu.Portal>
                    </DropdownMenu.Root>
                    <IconButton
                      icon={Ban}
                      label={t('Jangan potong {name}', { name: layerName(i, color) })}
                      onClick={() => changeLayers({ skipped: [...spec.skipped, color] })}
                    />
                    {joinedIn(color).length > 0 && (
                      <div className="joined">
                        <span>{t('Digabung:')}</span>
                        {joinedIn(color).map((other) => (
                          <button
                            key={other}
                            type="button"
                            aria-label={t('Pisahkan {name}', { name: nameOf(other) })}
                            title={t('Pisahkan {name}', { name: nameOf(other) })}
                            onClick={() =>
                              changeLayers({ joined: spec.joined.filter((pair) => pair.color !== other) })
                            }
                          >
                            <span className="swatch" style={{ background: other }} />
                            {nameOf(other)}
                            <X size={14} aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
          {skipped.length > 0 && (
            <>
              <p className="hint">{t('Tidak dipotong, misalnya karena sama dengan warna kaos:')}</p>
              <ul className="color-layers">
                {skipped.map((color) => (
                  <li key={color}>
                    <span className="swatch" style={{ background: color }} />
                    <span className="name">{nameOf(color)}</span>
                    <IconButton
                      icon={Scissors}
                      label={t('Potong {name}', { name: nameOf(color) })}
                      onClick={() => changeLayers({ skipped: spec.skipped.filter((c) => c !== color) })}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

/** Longest side in pixels, enough for a sharp screen. */
const PICTURE_PIXELS = 520;

interface ColorsProps {
  picture: NonNullable<ColorLayers['picture']>;
  skipped: string[];
  chosen: string | undefined;
}
/** The whole design in the colors that were found, with the chosen one brought out. */
function Colors({ picture, skipped, chosen }: ColorsProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const { palette, labels, width, height } = picture;
    const step = Math.max(1, Math.max(width, height) / PICTURE_PIXELS);
    const [w, h] = [Math.ceil(width / step), Math.ceil(height / step)];
    Object.assign(canvas.current!, { width: w, height: h });
    const g = canvas.current!.getContext('2d')!;
    const image = g.createImageData(w, h);
    const colors = palette.map((color) => [
      ...[1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16)),
      skipped.includes(color) ? 0 : chosen === undefined || color === chosen ? 255 : 80,
    ]);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const label = labels[Math.floor(y * step) * width + Math.floor(x * step)];
        if (label) image.data.set(colors[label - 1]!, (y * w + x) * 4);
      }
    g.putImageData(image, 0, 0);
  }, [picture, skipped, chosen]);
  return <canvas ref={canvas} className="colors" role="img" aria-label={t('Desain dalam warna polyflex')} />;
}
