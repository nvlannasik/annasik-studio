import { useEffect, useRef, useState } from 'react';
import { locale } from './i18n';
import { rowName } from './table';
import type { Design } from './useDesign';

export interface CardProblem {
  row: number;
  /** Empty when nothing is known about the person. */
  name: string;
  what: string[];
}

const DELAY_MS = 300;
const SLICE_MS = 12;

/** Looks at every card a moment after a change, in small parts so that the screen keeps moving. */
export function useCardCheck(design: Design): CardProblem[] {
  const { card, content, checkCard } = design;
  const check = useRef(checkCard);
  check.current = checkCard;
  const [problems, setProblems] = useState<CardProblem[]>([]);
  const language = locale();
  // biome-ignore lint/correctness/useExhaustiveDependencies: what is wrong is told in the language.
  useEffect(() => {
    if (!card) return;
    let isGone = false;
    const timer = setTimeout(async () => {
      const found: CardProblem[] = [];
      let since = performance.now();
      for (let row = 0; row < Math.max(1, content.data.rows.length); row++) {
        const what = check.current(row);
        if (what.length) found.push({ row, name: rowName(content.data, row), what });
        if (performance.now() - since < SLICE_MS) continue;
        await new Promise((resolve) => setTimeout(resolve));
        if (isGone) return;
        since = performance.now();
      }
      setProblems(found);
    }, DELAY_MS);
    return () => {
      isGone = true;
      clearTimeout(timer);
    };
  }, [card, content, language]);
  return problems;
}
