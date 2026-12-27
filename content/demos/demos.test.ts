import { Chess } from 'chessops/chess';
import { makeBoardFen, parseFen } from 'chessops/fen';
import type { SquareName } from 'chessops/types';
import { parseSquare, parseUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import type { Demo } from '../../src/exercise/demo';
import { languages } from '../../src/i18n/language.svelte';
import { exercises } from '../../src/practice/exercises';
import { sources } from '../../src/sources/sources';
import { demos } from '.';

test('there is a demo for every exercise', () => {
  expect(Object.keys(demos).sort()).toEqual(exercises.map(({ key }) => key).sort());
});

describe.each(Object.entries(demos))('the demo for %s', (_, demo) => {
  test('has three to eight steps, and the last one is a question', () => {
    const shown = [...demo.steps.map(({ text }) => text), demo.question];
    expect(shown.length).toBeGreaterThanOrEqual(3);
    expect(shown.length).toBeLessThanOrEqual(8);
    for (const words of Object.values(demo.question)) expect(words).toContain('?');
  });

  test('only has moves that follow the rules, and White makes the first one', () => {
    expect(start(demo).turn).toBe('white');
    // Throws at the first one that does not.
    expect(positions(demo)).toHaveLength(demo.steps.length);
  });

  test('has at most 12 words in a step, and names no squares, in every language', () => {
    for (const text of [...demo.steps.map(({ text }) => text), demo.question]) {
      expect(Object.keys(text).sort()).toEqual(Object.keys(languages).sort());
      for (const words of Object.values(text)) {
        expect(words.trim(), words).not.toBe('');
        expect(words.trim().split(/\s+/).length, words).toBeLessThanOrEqual(12);
        expect(words).not.toMatch(/[a-h][1-8]|[0O]-[0O]/i);
      }
    }
  });

  test('says check and checkmate when it is one', () => {
    const all = positions(demo);
    demo.steps.forEach(({ move, text }, i) => {
      if (!move) return;
      const isMate = all[i]!.isCheckmate();
      expect(/matt!/i.test(text.de), text.de).toBe(isMate);
      expect(/checkmate!/i.test(text.en), text.en).toBe(isMate);
      if (all[i]!.isCheck() && !isMate) {
        expect(text.de).toMatch(/schach/i);
        expect(text.en).toMatch(/check/i);
      }
    });
  });

  test('has a source that the page of sources names', () => {
    const groups = sources.flatMap(({ groups }) => groups);
    const named = groups.find(({ topic }) => topic === 'demos')?.works;
    expect(named).toContainEqual({ text: demo.source });
  });

  test('draws every arrow from a piece, and something on the last position', () => {
    const all = positions(demo);
    demo.steps.forEach(({ marks = '' }, i) => {
      for (const mark of marks.split(' ').filter(Boolean)) {
        expect(mark).toMatch(/^([a-h][1-8]){1,2}$/);
        const from = parseSquare(mark.slice(0, 2) as SquareName);
        if (mark.length > 2) expect(all[i]!.board.occupied.has(from), mark).toBe(true);
      }
    });
    expect(demo.steps.at(-1)!.marks).toBeTruthy();
  });
});

const start = ({ fen }: Demo) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap();

/** What is on the board in each step. */
function positions(demo: Demo): Chess[] {
  const position = start(demo);
  return demo.steps.map(({ move }) => {
    if (move) {
      const parsed = parseUci(move);
      if (!parsed || !position.isLegal(parsed)) {
        throw new Error(`${move} is against the rules in ${makeBoardFen(position.board)}`);
      }
      position.play(parsed);
    }
    return position.clone();
  });
}
