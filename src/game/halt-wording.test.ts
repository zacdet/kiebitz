import { expect, test } from 'vitest';
import type { Blunder } from '../blunder/blunder';
import deAftermath from '../i18n/de/aftermath';
import deHalt from '../i18n/de/halt';
import deWhy from '../i18n/de/why';
import { INITIAL_FEN } from 'chessops/fen';
import { play } from '../why/play.test-support';
import type { WhyBlunder } from '../why/game';
import { describeHalt, whyHalt } from './halt-wording';
import { Halting } from './halting';

const texts = { halt: deHalt, aftermath: deAftermath, why: deWhy };

/** A halt after `1 e4 e5 2 g4`. */
function halt(cost: Blunder['cost'], reply = 'd7d5 e4d5 d8d5'): Halting {
  const before = 'e2e4 e7e5';
  const line = play(INITIAL_FEN, `${before} g2g4 ${reply}`.trim());
  const better = play(INITIAL_FEN, `${before} g1f3`);
  return Halting.at({ line: line.at(3), cost, better: better.at(2) });
}

const lines = (halting: Halting) => describeHalt(halting, texts).split('\n');

test('it says what the board shows, and from the reply on what the blunder costs', () => {
  let halting = halt('worse');
  expect(lines(halting)).toEqual(['Das war ein Blunder']);
  halting = halting.proceed();
  expect(lines(halting)).toEqual(['Antwort des Gegners']);
  halting = halting.proceed();
  const cost = 'Deine Stellung wird schlechter';
  expect(lines(halting)).toEqual([cost, 'Antwort des Gegners']);
  halting = halting.proceed();
  expect(lines(halting)).toEqual([cost, 'So kann es weitergehen']);
  halting = halting.goBack();
  expect(lines(halting)).toEqual([cost, 'Finde einen besseren Zug']);
  halting = halting.reveal();
  expect(lines(halting)).toEqual([cost, 'Lösung']);
  halting = halting.goBack();
  // It has just shown a better one.
  expect(lines(halting)).toEqual([cost, 'Du bist am Zug']);
});

test.each([
  ['mate', 'Das führt zum Matt'],
  ['material', 'Das kostet Material'],
  ['missed', 'Nur eine Chance verpasst'],
  ['draw', 'Das führt zum Remis'],
] as const)('what it costs has the same words as at a puzzle: %s', (cost, words) => {
  expect(lines(halt(cost).goBack())[0]).toBe(words);
});

test('if the blunder has ended the game, it says at once what that costs', () => {
  expect(lines(halt('draw', ''))).toEqual(['Das führt zum Remis', 'Das war ein Blunder']);
});

test('there is one sentence about the reason, once it is known what the blunder costs', () => {
  const lost: WhyBlunder['lost'] = {
    kind: 'newSquare',
    says: 'newSquare',
    pieces: ['queen'],
    about: 30,
  };
  const missed: WhyBlunder['missed'] = { kind: 'mate', says: 'mateAtOnce', pieces: [], marks: [] };
  const start = halt('material');
  const says = (why: WhyBlunder) => whyHalt(start.goBack().decide(why), texts);

  expect(whyHalt(start, texts)).toBe('');
  expect(whyHalt(start.goBack(), texts)).toBe('Grund wird noch geprüft');
  expect(says({ lost })).toBe('Deine Dame wird auf dem neuen Feld geschlagen.');
  expect(says({ lost, missed })).toBe('Deine Dame wird auf dem neuen Feld geschlagen.');
  expect(says({ missed })).toBe('Du hast etwas verpasst.');
  expect(says({})).toBe('Grund nicht sicher');
  expect(whyHalt(start.reveal().decide({ missed }), texts)).toBe('Du konntest sofort mattsetzen.');
});
