import {
  applyMatrix,
  bounds,
  cleanPaths,
  type Letter,
  letterOf,
  type Path,
  parsePath,
  simplifyLoop,
  weld,
} from '@jinka/core';
import { Blob, Buffer, Face, Feature, Font, shape } from 'harfbuzzjs';

/** Letter size (1 em) that text is made at. The design is scaled afterwards, like an imported SVG. */
export const EM_MM = 50;
// Finer than SVG import, because text is often enlarged a lot after it is made.
const FLATTEN_MM = 0.005;

export interface TextOptions {
  text: string;
  /** Extra space between letters, as a share of the letter size. */
  letterSpacing: number;
  /** How wide the letters and the room between them are, compared with the font. */
  stretch: number;
  /** Distance between lines, as a multiple of the letter size. */
  lineHeight: number;
  align: 'left' | 'center' | 'right';
  /** Join letters that touch. Otherwise only the parts within one letter are joined. */
  weld: boolean;
}
export interface TextOutlines {
  paths: Path[];
  /** Characters the font has no letter for. */
  missing: string[];
}
export interface TextFont {
  font: Font;
  unitsPerEm: number;
}

export function loadFont(data: Uint8Array): TextFont {
  const signature = String.fromCharCode(...data.subarray(0, 4));
  if (signature.startsWith('wOF')) throw new Error('Font WOFF belum didukung. Pakai file TTF atau OTF.');
  const face = new Face(new Blob(data));
  const isEmpty = face.collectUnicodes().length === 0;
  if (isEmpty) throw new Error('File ini bukan font TTF atau OTF yang bisa dipakai.');
  return { font: new Font(face), unitsPerEm: face.upem };
}

const apart = () => [new Feature('liga', 0), new Feature('clig', 0)];

export function textToPaths({ font, unitsPerEm }: TextFont, o: TextOptions): TextOutlines {
  const mm = EM_MM / unitsPerEm;
  const missing = new Set<string>();
  // Joined letter pairs cannot be spaced apart, so they are switched off, as browsers do.
  const features = o.letterSpacing ? apart() : [];

  const lines = o.text.split(/\r?\n/).map((text, row) => {
    const buffer = new Buffer();
    buffer.addText(text.replace(/\t/g, ' '));
    buffer.guessSegmentProperties();
    shape(font, buffer, features);
    const positions = buffer.getGlyphPositions();
    let x = 0;
    return buffer.getGlyphInfos().map((glyph, i): Path[] => {
      const { xAdvance, xOffset, yOffset } = positions[i]!;
      const at = x;
      x += xAdvance * mm + o.letterSpacing * EM_MM;
      if (glyph.codepoint === 0) {
        missing.add(String.fromCodePoint(text.codePointAt(glyph.cluster)!));
        return [];
      }
      // Font outlines have y pointing up.
      const outline = parsePath(font.glyphToPath(glyph.codepoint), FLATTEN_MM / mm);
      const y = row * o.lineHeight * EM_MM - yOffset * mm;
      const left = (at + xOffset * mm) * o.stretch;
      return cleanPaths(applyMatrix(outline, [mm * o.stretch, 0, 0, -mm, left, y]));
    });
  });

  // Lines are aligned by what is visible, not by the invisible space around letters.
  const boxes = lines.map((glyphs) => bounds(glyphs.flat()));
  const widest = Math.max(0, ...boxes.map((b) => b.w).filter(Number.isFinite));
  const share = { left: 0, center: 0.5, right: 1 }[o.align];
  const glyphs = lines.flatMap((line, i) => {
    const { x, w } = boxes[i]!;
    return line.map((paths) => applyMatrix(paths, [1, 0, 0, 1, (widest - w) * share - x, 0]));
  });
  const joined = o.weld ? weld(glyphs.flat()) : glyphs.flatMap(weld);
  const paths = joined.map((p) => ({ closed: true, pts: simplifyLoop(p.pts, FLATTEN_MM) }));
  return { paths: paths.filter((p) => p.pts.length > 2), missing: [...missing] };
}

/** Fine enough to compare letters with. */
const ROUGH_MM = EM_MM / 500;
/**
 * The letters of one line, standing on y = 0, each with its place in the text. null when the font does not have all.
 */
export function glyphsOf(
  { font, unitsPerEm }: TextFont,
  text: string,
): { glyphs: Letter[]; columns: number[] } | null {
  const mm = EM_MM / unitsPerEm;
  const buffer = new Buffer();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  shape(font, buffer, apart());
  const positions = buffer.getGlyphPositions();
  const byColumn = new Map<number, Path[]>();
  let x = 0;
  for (const [i, { codepoint, cluster }] of buffer.getGlyphInfos().entries()) {
    if (codepoint === 0) return null;
    const { xAdvance, xOffset, yOffset } = positions[i]!;
    const outline = parsePath(font.glyphToPath(codepoint), ROUGH_MM / mm);
    const placed = applyMatrix(outline, [mm, 0, 0, -mm, x + xOffset * mm, -yOffset * mm]);
    x += xAdvance * mm;
    // An accent belongs to its letter. A space has no lines.
    if (placed.length) byColumn.set(cluster, [...(byColumn.get(cluster) ?? []), ...placed]);
  }
  return { glyphs: [...byColumn.values()].map(letterOf), columns: [...byColumn.keys()] };
}
