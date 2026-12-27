import { makeFen } from 'chessops/fen';
import { expect, test } from 'vitest';
import { NODES, type Engine } from '../src/engine/engine';
import { readPack } from '../src/exercise/puzzle';
import cases from '../src/why/cases.json';
import { gameUpTo, readFinding, type Case } from '../src/why/cases.test-support';
import { whatTheAppSays } from './sample';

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
    kind: 'winning',
    says: 'wasUncovered',
    reason: 'Du konntest den ungedeckten Turm schlagen.',
    marks: ['a5f5', 'f5'],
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
