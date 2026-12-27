import { makeBoardFen } from 'chessops/fen';
import { expect, test } from 'vitest';
import type { Mark } from '../board/marks';
import { Playback, type Demo } from './demo';

/** The king has to give way, and the pawn gets through. */
const demo: Demo = {
  fen: '4k3/8/3KP3/8/8/8/8/8 w - - 0 1',
  source: 'own',
  steps: [
    { marks: 'e6e8 e8', text: { de: 'Ziel', en: 'Goal' } },
    { move: 'e6e7', text: { de: 'Vor', en: 'On' } },
    { move: 'e8f7', marks: 'f7e8 d6d7', text: { de: 'Weg', en: 'Away' } },
  ],
  question: { de: 'Wer muss ziehen?', en: 'Who has to move?' },
};

/** What there is to see and to read: the pieces, the marks and the text. */
const shown = ({ line, marks, text }: Playback) => [
  makeBoardFen(line.position.board),
  marks,
  text.en,
];

const e8 = 60;
const goal = [
  '4k3/8/3KP3/8/8/8/8/8',
  [
    { kind: 'arrow', from: 44, to: e8 },
    { kind: 'circle', square: e8 },
  ] satisfies Mark[],
  'Goal',
];
const on = ['4k3/4P3/3K4/8/8/8/8/8', [], 'On'];
const away = [
  '8/4Pk2/3K4/8/8/8/8/8',
  // The first one starts at a piece of the opponent.
  [
    { kind: 'arrow', from: 53, to: e8, theirs: true },
    { kind: 'arrow', from: 43, to: 51 },
  ] satisfies Mark[],
  'Away',
];
/** What to ask oneself, while everything stays on the board. */
const question = [...away.slice(0, 2), 'Who has to move?'];

test('a demo goes through its steps by itself and ends with the question', () => {
  const start = Playback.of(demo);
  expect(shown(start)).toEqual(goal);
  expect(start.runs).toBe(true);
  const second = start.proceed();
  expect(shown(second)).toEqual(on);
  expect(second.runs).toBe(true);
  const third = second.proceed();
  expect(shown(third)).toEqual(away);
  expect(third.runs).toBe(true);
  const last = third.proceed();
  expect(shown(last)).toEqual(question);
  expect(last.runs).toBe(false);
  expect(last.proceed()).toBe(last);
});

test('whoever goes back or on by themselves stops it', () => {
  const start = Playback.of(demo);
  const second = start.forward();
  expect(shown(second)).toEqual(on);
  expect(second.runs).toBe(false);
  expect(second.proceed()).toBe(second);
  const last = second.forward().forward();
  expect(shown(last)).toEqual(question);
  expect(shown(last.back())).toEqual(away);
  expect(last.back().runs).toBe(false);
  expect(shown(last.back().back().back())).toEqual(goal);

  expect(last.forward(), 'there is nothing after it').toBe(last);
  expect(start.back(), 'there is nothing before it').toBe(start);
});

test('whoever has a closer look stops it as well', () => {
  const second = Playback.of(demo).proceed().stop();
  expect(shown(second)).toEqual(on);
  expect(second.runs).toBe(false);
  expect(shown(second.forward())).toEqual(away);
});

test('it can be played again at any time', () => {
  const start = Playback.of(demo);
  const last = start.forward().forward().forward();
  expect(last.isOver).toBe(true);
  for (const playback of [start.proceed().proceed(), start.forward().back(), start.stop(), last]) {
    const again = playback.again();
    expect(shown(again)).toEqual(goal);
    expect(again.runs).toBe(true);
  }
});
