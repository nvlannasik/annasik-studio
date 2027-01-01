import { bounds, type ColorShape, type Path } from '@jinka/core';
import { Search } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { lettersOf } from './edits';
import { canReadLocalFonts, type FontChoice, readLocalFonts } from './fonts';
import { t, tKnown } from './i18n';
import { type FontMatch, findFonts } from './matching';
import { toData } from './PrintSheet';
import { messageOf } from './text';
import { outline } from './textLines';
import { placeOf, specOf, type TracedText } from './traced';
import type { Outlines } from './useDesign';

/** The fonts to choose from, and what to do with those of the computer once it gives them. */
export interface FontShelf {
  fonts: FontChoice[];
  addFonts: (added: FontChoice[]) => void;
}

const hasLocalFonts = (fonts: FontChoice[]) => fonts.some(({ group }) => group === 'Di komputer ini');
/** Below this it is another font, or the words are not those in the photo. */
const ALIKE = 0.6;

/** Letters at the size they are made at, standing on 0, and what they were made for. */
type Made = Outlines & { match: FontMatch };
/** Comes a moment later than the font is chosen. Until then there is what was there before. */
function useLetters(words: string, match: FontMatch, fonts: FontChoice[]): Made | null {
  const [made, setMade] = useState<Made | null>(null);
  const font = fonts.find(({ id }) => id === match.fontId);
  useEffect(() => {
    let isGone = false;
    // It could be read a moment ago, when it was compared.
    if (font)
      outline(specOf(words, match), font).then(
        (letters) => !isGone && setMade({ ...letters, match }),
        console.error,
      );
    return () => {
      isGone = true;
    };
  }, [words, match, font]);
  return made;
}

interface LetteringProps {
  text: TracedText;
  fonts: FontChoice[];
  children: (d: string) => ReactNode;
}
/** A text where its letters were, in mm on the drawing. */
export function Lettering({ text, fonts, children }: LetteringProps) {
  const made = useLetters(text.words, text.matches[text.chosen]!, fonts);
  if (!made) return null;
  const { at, scale } = placeOf(made.match, text.moved);
  return <g transform={`translate(${at.join(' ')}) scale(${scale})`}>{children(toData(made.paths))}</g>;
}

interface FindFontProps extends FontShelf {
  shapes: ColorShape[];
  /** The letters of one line. */
  roots: number[];
  onFound: (words: string, matches: FontMatch[]) => void;
}
/** Asks what the letters say, and looks for the fonts that look most like them. */
export function FindFont({ shapes, roots, fonts, addFonts, onFound }: FindFontProps) {
  const id = useId();
  const [words, setWords] = useState('');
  const [going, setGoing] = useState<{ done: number; all: number } | null>(null);
  const [problem, setProblem] = useState('');
  const search = useRef<AbortController>(null);
  const picked = roots.join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: what it looks for is gone when these change.
  useEffect(() => () => search.current?.abort(), [shapes, picked]);

  async function find() {
    search.current = new AbortController();
    const { signal } = search.current;
    const said = words.trim().replace(/\s+/g, ' ');
    setProblem('');
    setGoing({ done: 0, all: 1 });
    try {
      let all = fonts;
      if (canReadLocalFonts() && !hasLocalFonts(fonts)) {
        // Without those of the computer there are still the others.
        const local = await readLocalFonts().catch(() => []);
        if (local.length) addFonts(local);
        all = [...fonts, ...local];
      }
      const wanted = { letters: lettersOf(shapes, roots), words: said };
      const matches = await findFonts(wanted, all, signal, (done) => setGoing({ done, all: all.length }));
      if (matches.length) onFound(said, matches);
      else setProblem(t('Tidak ada font yang punya semua huruf ini, atau hurufnya tidak terbaca.'));
    } catch (e) {
      if (!signal.aborted) setProblem(messageOf(e));
    } finally {
      setGoing(null);
    }
  }

  return (
    <section>
      <h2>{t('Ganti jadi teks')}</h2>
      <p className="hint">
        {t('Pilih semua huruf di satu baris, lalu ketik tulisannya persis seperti di foto.')}
      </p>
      <form
        className="words"
        onSubmit={(e) => {
          e.preventDefault();
          find();
        }}
      >
        <div className="field">
          <label htmlFor={id}>{t('Tulisannya')}</label>
          <input
            id={id}
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={words}
            disabled={going !== null}
            onChange={(e) => setWords(e.target.value)}
          />
        </div>
        {going ? (
          <>
            <progress aria-label={t('Mencari font…')} value={going.done} max={going.all} />
            <button type="button" onClick={() => search.current?.abort()}>
              {t('Berhenti mencari')}
            </button>
          </>
        ) : (
          <button type="submit" disabled={!words.trim()}>
            <Search size={17} aria-hidden="true" />
            {t('Cari font yang mirip')}
          </button>
        )}
      </form>
      <p className="hint" role="status">
        {problem}
      </p>
    </section>
  );
}

const Preview = ({ paths }: { paths: Path[] }) => {
  if (!paths.length) return null;
  const { x, y, w, h } = bounds(paths);
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} preserveAspectRatio="xMinYMid meet" aria-hidden="true">
      <path d={toData(paths)} fillRule="evenodd" />
    </svg>
  );
};

interface FontRowProps {
  words: string;
  match: FontMatch;
  fonts: FontChoice[];
  checked: boolean;
  onChoose: () => void;
}
function FontRow({ words, match, fonts, checked, onChoose }: FontRowProps) {
  const made = useLetters(words, match, fonts);
  return (
    <label>
      <input type="radio" name="match" checked={checked} onChange={onChoose} />
      <span>{fonts.find(({ id }) => id === match.fontId)?.name}</span>
      {made && <Preview paths={made.paths} />}
      {made?.notes.map((note) => (
        <span key={note} className="hint">
          {tKnown(note)}
        </span>
      ))}
    </label>
  );
}

interface WordsPanelProps {
  text: TracedText;
  fonts: FontChoice[];
  onChange: (to: Partial<TracedText>) => void;
  onRemove: () => void;
  /** Its color. */
  children: ReactNode;
}
/** For a text that took the place of letters. */
export function WordsPanel({ text, fonts, onChange, onRemove, children }: WordsPanelProps) {
  const id = useId();
  const { words, matches, chosen } = text;
  return (
    <>
      <div className="field">
        <label htmlFor={id}>{t('Tulisannya')}</label>
        <input
          id={id}
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={words}
          onChange={(e) => onChange({ words: e.target.value })}
        />
      </div>
      <p className="hint">
        {t('Cocokkan lagi dengan foto, terutama angkanya. App tidak membaca tulisannya.')}
      </p>
      <fieldset>
        <legend>{t('Font yang paling mirip')}</legend>
        <div className="matches" role="radiogroup" aria-label={t('Font yang paling mirip')}>
          {matches.map((match, i) => (
            <FontRow
              key={match.fontId}
              words={words}
              match={match}
              fonts={fonts}
              checked={i === chosen}
              onChoose={() => onChange({ chosen: i })}
            />
          ))}
        </div>
      </fieldset>
      {!hasLocalFonts(fonts) && (
        <p className="hint">
          {t(
            'Font di komputer ini tidak ikut dicoba. Di Chrome atau Edge, izinkan font di pengaturan situs, urungkan, lalu cari lagi.',
          )}
        </p>
      )}
      {matches[0]!.score < ALIKE && (
        <p className="hint">
          {t(
            'Tidak ada font yang benar-benar mirip. Periksa apakah tulisannya sama dengan huruf yang dipilih, atau urungkan dan biarkan bentuknya.',
          )}
        </p>
      )}
      {children}
      <button type="button" className="danger" onClick={onRemove}>
        {t('Hapus teks')}
      </button>
    </>
  );
}
