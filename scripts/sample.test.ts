import { makeFen } from 'chessops/fen';
import { describe, expect, test } from 'vitest';
import { NODES, type Engine } from '../src/engine/engine';
import { readPack } from '../src/exercise/puzzle';
import { engineFor, lineOf, twoReplies } from '../src/why/blunders.test-support';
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
  // Where the solution begins, it does not come up again.
  const { lost, loses, kind, reason, marks } = await said('XbyX1');
  expect({ lost, loses, kind, reason, marks }).toEqual({
    lost: 'newSquare',
    loses: 'Deine Dame wird auf dem neuen Feld geschlagen.',
    kind: undefined,
    reason: undefined,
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

  /** An engine that finds these scores after the blunder, first at a million positions, then at two. */
  const engineThatFinds = (atFirst: number, later: number): Engine => ({
    search: ({ turn }, nodes) => {
      const after = { cp: nodes === NODES ? atFirst : later, moves: reply };
      return Promise.resolve(readFinding(turn === 'white' ? { cp: 400, moves: best } : after));
    },
  });

  test('the list says what the move loses and what the engine expects', async () => {
    const engine = engineThatFinds(150, 150);
    expect(await whyItWasABlunder(play(fen, 'f8g8 d3e5'), engine, 1534)).toEqual({
      fen: '6k1/5ppp/3p4/8/8/3N4/5PPP/6K1 w - - 1 2',
      last: 'f8g8',
      blunder: 'd3e5',
      best,
      reply,
      halts: true,
      lost: 'newSquare',
      loses: 'Dein Springer wird auf dem neuen Feld geschlagen.',
    });
  });

  test('if the opponent wins with a motif, the list says what the board shows there', async () => {
    // From c2, the knight attacks the king and the rook.
    const start = '6k1/5ppp/8/8/1n6/8/5PPP/R3K3 b - - 0 1';
    const engine: Engine = {
      search: ({ turn }) => {
        const before = { cp: 200, moves: 'e1d2 h7h6 a1a4 b4d5 a4a8 h8h7' };
        const after = { cp: 500, moves: 'b4c2 e1d2 c2a1 d2d3 h7h6 d3d4 h8h7 d4d5' };
        return Promise.resolve(readFinding(turn === 'white' ? before : after));
      },
    };
    expect(await whyItWasABlunder(play(start, 'g8h8 h2h3'), engine, 1534)).toMatchObject({
      lost: 'theirMotif',
      loses: 'Gabel: Der gegnerische Springer greift König und Turm an.',
      proof: ['a1', 'c2a1', 'c2e1'],
    });
  });

  test('the list has the reply that the board shows, even if a longer look finds another one', async () => {
    const line = lineOf(twoReplies);
    const said = await whyItWasABlunder(line, engineFor(twoReplies, line).engine, 2627);
    expect(said.reply.split(' ')[0]).toBe('f2e3');
    expect(said.proof, 'the bishop goes on from there').toEqual(['c2g2', 'e3g5', 'g5']);
  });

  test('the app halts there if the first look is enough for it, as in a game', async () => {
    const blunder = play(fen, 'f8g8 d3e5');
    // After the move, White is still four pawns ahead.
    const late = await whyItWasABlunder(blunder, engineThatFinds(-400, 150), 1534);
    expect(late).toMatchObject({ halts: false, lost: 'newSquare' });
    const early = await whyItWasABlunder(blunder, engineThatFinds(150, -400), 1534);
    expect(early).toMatchObject({ halts: true, lost: 'newSquare' });
  });

  test('there is no list if the engine does not work', async () => {
    const search = () => Promise.resolve(undefined);
    const blunder = play(fen, 'f8g8 d3e5');
    await expect(whyItWasABlunder(blunder, { search }, 1534)).rejects.toThrow('does not work');
  });
});
