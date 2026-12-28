import { makeFen } from 'chessops/fen';
import { describe, expect, test } from 'vitest';
import { NODES, type Engine } from '../src/engine/engine';
import { readPack } from '../src/exercise/puzzle';
import cases from '../src/why/cases.json';
import { gameUpTo, readFinding, type Case } from '../src/why/cases.test-support';
import { play } from '../src/why/play.test-support';
import { whatTheAppSays, whyItWasABlunder } from './sample';

/** What the app says about a wrong move in `cases.json`, with an engine that knows only that one. */
async function said(id: string) {
  const one = (cases as Case[]).find(({ puzzle }) => puzzle.id === id)!;
  const wrong = gameUpTo(one);
  const engine: Engine = {
    search: (position, nodes) => {
      const isStart = makeFen(position.toSetup()) === makeFen(wrong.first().position.toSetup());
      const known = isStart ? one.start : nodes === NODES ? one.after : one.deeper;
      return Promise.resolve(readFinding(known));
    },
  };
  const source = { name: '', url: '', license: '', sha256: '' };
  const [puzzle] = readPack({ area: 'tactics', source, puzzles: [one.puzzle] });
  return whatTheAppSays(puzzle!, wrong, engine);
}

test('the list says what the app says and shows after a wrong move', async () => {
  expect(await said('W2kmg')).toEqual({
    fen: '1R6/2pr4/3k1p2/R4r2/1p6/7P/6P1/6K1 w - - 2 45',
    last: 'c5d6',
    solution: 'a5f5',
    wrong: 'a5a4',
    reply: 'c7c5',
    cost: 'worse',
    lost: undefined,
    loses: undefined,
    kind: 'winning',
    says: 'wasUncovered',
    reason: 'Du konntest den ungedeckten Turm schlagen.',
    marks: ['a5f5', 'f5'],
  });
});

test('what stands next to the reply is there as well', async () => {
  const both = await said('systE');
  expect(both).toMatchObject({
    reply: 'd2f2',
    cost: 'material',
    lost: 'newSquare',
    loses: 'Dein Springer wird auf dem neuen Feld geschlagen.',
    kind: 'winning',
    reason: 'Gabel: Dein Springer greift König und Turm an.',
  });
  // If nothing else is certain, it stands at the solution once more.
  const { lost, loses, kind, reason, marks } = await said('XbyX1');
  expect({ lost, loses, kind, reason, marks }).toEqual({
    lost: 'newSquare',
    loses: 'Deine Dame wird auf dem neuen Feld geschlagen.',
    kind: undefined,
    reason: 'Deine Dame wird auf dem neuen Feld geschlagen.',
    marks: ['e2c2'],
  });
});

test('that the opponent gives mate is no reason, but it stands in the list', async () => {
  const { cost, kind, says, reason, marks } = await said('Fjwg7');
  expect({ cost, kind, says, reason, marks }).toEqual({
    cost: 'mate',
    kind: undefined,
    says: undefined,
    reason: 'Nach deinem Zug setzt der Gegner matt.',
    marks: ['g3f4'],
  });
});

test('and if the reason is not certain, it says that as well', async () => {
  const { kind, says, reason, marks } = await said('b4VD1');
  expect({ kind, says, reason, marks }).toEqual({
    kind: undefined,
    says: undefined,
    reason: 'Grund nicht sicher',
    marks: ['g6d3'],
  });
});

describe('about a blunder from a game', () => {
  // White has a knight more, and a pawn could take it on its new square.
  const fen = '5k2/5ppp/3p4/8/8/3N4/5PPP/6K1 b - - 0 1';
  const best = 'd3b4 h7h6 h2h3 g8h7 g1h2';
  const reply = 'd6e5 h2h3 h7h6 g1f1 g8h7';

  /** An engine that finds the same every time, except before the blunder when it looks for longer. */
  function engineWith(later = best) {
    const searches: number[] = [];
    const search: Engine['search'] = ({ turn }, nodes) => {
      searches.push(nodes);
      const before = { cp: 400, moves: nodes === NODES ? best : later };
      return Promise.resolve(readFinding(turn === 'white' ? before : { cp: 150, moves: reply }));
    };
    return { searches, engine: { search } satisfies Engine };
  }

  test('the list says what the move loses and what the engine expects', async () => {
    const { searches, engine } = engineWith();
    expect(await whyItWasABlunder(play(fen, 'f8g8 d3e5'), engine)).toEqual({
      fen: '6k1/5ppp/3p4/8/8/3N4/5PPP/6K1 w - - 1 2',
      last: 'f8g8',
      wrong: 'd3e5',
      best,
      reply,
      lost: 'newSquare',
      loses: 'Dein Springer wird auf dem neuen Feld geschlagen.',
    });
    expect(searches).toEqual([NODES, NODES, 2 * NODES, 2 * NODES]);
  });

  test('the engine only looks twice if the first look has found a reason', async () => {
    const { searches, engine } = engineWith();
    const { lost, missed } = await whyItWasABlunder(play(fen, 'f8g8 h2h3'), engine);
    expect({ lost, missed }).toEqual({ lost: undefined, missed: undefined });
    expect(searches).toEqual([NODES, NODES]);
  });

  test('no reason stands that the second look does not find', async () => {
    const { engine } = engineWith('d3e5 d6e5 h2h3 h7h6 g1f1 g8h7');
    const { best, lost } = await whyItWasABlunder(play(fen, 'f8g8 d3e5'), engine);
    expect({ best, lost }).toEqual({ best: 'd3e5 d6e5 h2h3 h7h6 g1f1 g8h7', lost: undefined });
  });
});
