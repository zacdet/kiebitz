import { expect, test } from 'vitest';
import { strategyPuzzles } from './neilgd.ts';

const header =
  'internal_id,lichess_game_id,move_number,lichess_url,fen,best_move,difficulty,initiative,development,endgame,space,trading,prophylaxis,coordination,exploitingweakness,kingsafety,restriction,fixingstructure,centrecontrol,other,side_to_move';
/** The first rows of the collection. */
const bishop =
  '31230,ggikeVoy,13,https://lichess.org/ggikeVoy#13,r2qkbnr/1ppn1pp1/p3p2p/3pPb2/B4P2/5N2/PPPP2PP/RNBQ1RK1 b kq - 1 7,b7b5,1,0,0,0,1,0,0,0,0,0,0,0,0,0,b';
const rook =
  '31231,psEIUntl,56,https://lichess.org/psEIUntl#56,5rk1/pp4p1/5nB1/P2p4/6p1/1P2R3/2P2P2/6K1 w - - 0 29,e3e7,1,1,0,0,0,0,0,0,0,0,0,0,0,0,w';

const puzzles = (...rows: string[]) => strategyPuzzles([header, ...rows, ''].join('\n'));

test('a position of the collection becomes a puzzle that begins with the player’s move', () => {
  expect(puzzles(bishop, rook)).toEqual([
    {
      id: 'strategy-31230',
      fen: 'r2qkbnr/1ppn1pp1/p3p2p/3pPb2/B4P2/5N2/PPPP2PP/RNBQ1RK1 b kq - 1 7',
      moves: 'b7b5',
      rating: 1350,
      deviation: 150,
      themes: 'space',
    },
    {
      id: 'strategy-31231',
      fen: '5rk1/pp4p1/5nB1/P2p4/6p1/1P2R3/2P2P2/6K1 w - - 0 29',
      moves: 'e3e7',
      rating: 1350,
      deviation: 150,
      themes: 'initiative',
    },
  ]);
});

test('the rating is the middle of the step', () => {
  const graded = (step: number) => rook.replace(',e3e7,1,', `,e3e7,${step},`);
  const ratings = [1, 2, 3, 4].map((step) => puzzles(graded(step))[0]!.rating);
  // 1200 to 1500, 1500 to 1800, 1800 to 2000, and above
  expect(ratings).toEqual([1350, 1650, 1900, 2100]);
});

test('every theme has a name without blanks', () => {
  const all = rook.replace(/(,[01]){13},w$/, `${',1'.repeat(13)},w`);
  expect(puzzles(all)[0]!.themes).toBe(
    'initiative development endgameTechnique space trading prophylaxis coordination ' +
      'exploitingWeakness kingSafety restriction fixingStructure centreControl other',
  );
});

test('of a position that comes several times, the first stays', () => {
  const again = bishop.replace('31230', '31999').replace(',b7b5,1,', ',b7b5,3,');
  const later = again.replace('31999', '32000').replace('- 1 7', '- 5 9');
  expect(puzzles(bishop, rook, again, later)).toEqual(puzzles(bishop, rook));
});

test.each([
  ['a row that is cut off', rook.slice(0, 90)],
  ['a step that does not exist', rook.replace(',e3e7,1,', ',e3e7,5,')],
  ['a puzzle without a theme', rook.replace(',e3e7,1,1,', ',e3e7,1,0,')],
])('stops at %s', (_, row) => {
  expect(() => puzzles(bishop, row)).toThrow();
});

test('stops at a missing column', () => {
  expect(() => strategyPuzzles(`${header.replace('kingsafety,', '')}\n${rook}\n`)).toThrow();
});
