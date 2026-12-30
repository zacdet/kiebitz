import { makeFen } from 'chessops/fen';
import type { Color } from 'chessops/types';
import { describe, expect, test } from 'vitest';
import type { End, Entry } from './entry';
import { Game } from './game';
import { begin, move, play, readIn } from './game.test-support';
import { inFile } from './pgn.test-support';

/** What there is to see of a game. */
const seen = ({ beginning, end, line, turn }: Game) => ({
  beginning,
  end,
  turn,
  moves: line.first().rest,
  position: makeFen(line.position.toSetup()),
});

test('White moves first, and then the two take turns', () => {
  const white = begin('white');
  expect(white.turn).toBe('player');
  expect(play(white, 'e2e4').turn).toBe('opponent');
  expect(play(white, 'e2e4 e7e5').turn).toBe('player');

  const black = begin('black');
  expect(black.turn).toBe('opponent');
  expect(play(black, 'e2e4').turn).toBe('player');
});

test('every move becomes an entry, written like chess programs do, with the time it took', () => {
  const game = play(begin('white'), 'e2e4 b8c6 g1f3 d7d6 f1e2 c8g4')
    .play(move('e1h1'), 2500)
    .play(move('d8d7'), 700);
  expect(game.entries.map(({ kind }) => kind)).toEqual(['beginning', ...Array(8).fill('move')]);
  expect(game.entries.slice(-2)).toEqual([
    { kind: 'move', move: 'e1g1', duration: 2500 },
    { kind: 'move', move: 'd8d7', duration: 700 },
  ]);
});

test('a move against the rules changes nothing', () => {
  const game = begin('white');
  expect(game.play(move('e2e5'), 1000)).toBe(game);
});

/** Every way in which the board ends a game, always with the last of these moves. */
const endsOnBoard: { by: End['by']; winner?: Color; start?: string; moves: string }[] = [
  { by: 'checkmate', winner: 'black', moves: 'f2f3 e7e5 g2g4 d8h4' },
  { by: 'checkmate', winner: 'white', moves: 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7' },
  {
    // By Sam Loyd. Nobody has found a shorter one.
    by: 'stalemate',
    moves:
      'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6',
  },
  { by: 'repetition', moves: 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8' },
  { by: 'fiftyMoves', start: '8/8/4k3/8/8/4K3/4R3/8 w - - 97 80', moves: 'e2d2 e6e5 d2e2' },
  { by: 'tooFewPieces', start: '8/8/4k3/8/8/4Kp2/8/8 w - - 0 60', moves: 'e3f3' },
];

describe.each<Color>(['white', 'black'])('for a player with %s', (player) => {
  test.each(endsOnBoard)('the game ends by $by: $moves', ({ start, moves, ...end }) => {
    const all = moves.split(' ');
    let game = begin(player, start ? { start } : {});
    for (const one of all) {
      expect(game.end).toBeUndefined();
      game = play(game, one);
    }
    expect(game.end).toEqual({ kind: 'end', ...end });
    expect(game.entries.at(-1), 'it has an entry of its own').toEqual(game.end);
    expect(game.entries).toHaveLength(1 + all.length + 1);
    expect(game.turn, 'nobody has the turn').toBeUndefined();
  });
});

test('checkmate counts more than fifty moves without a pawn or a capture', () => {
  const game = play(begin('white', { start: '7k/8/6K1/8/8/8/8/R7 w - - 99 80' }), 'a1a8');
  expect(game.end).toEqual({ kind: 'end', by: 'checkmate', winner: 'white' });
});

test('a position in which somebody could still castle is not the same as one without that', () => {
  const back = 'e1e2 e8e7 e2e1 e7e8';
  const game = play(begin('white'), `e2e4 e7e5 ${back} ${back}`);
  expect(game.end, 'the pieces are there for the third time').toBeUndefined();
  expect(play(game, 'e1e2 e8e7').end?.by).toBe('repetition');
});

test('after the end, nobody moves any more', () => {
  const game = play(begin('white'), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8');
  expect(game.play(move('e2e4'), 1000)).toBe(game);
});

test('whoever resigns loses, on either turn, and only once', () => {
  for (const moves of ['e2e4', 'e2e4 e7e5']) {
    const game = play(begin('white'), moves).resign();
    expect(game.end).toEqual({ kind: 'end', by: 'resignation', winner: 'black' });
    expect(game.entries.at(-1)).toEqual(game.end);
    expect(game.turn).toBeUndefined();
    expect(game.resign()).toBe(game);
  }
  expect(begin('black').resign().end?.winner).toBe('white');
  const over = play(begin('white'), 'f2f3 e7e5 g2g4 d8h4');
  expect(over.resign(), 'it is over anyway').toBe(over);
});

describe('taking back', () => {
  const mate = 'f2f3 e7e5 g2g4 d8h4'.split(' ');
  const after = (player: Color, moves: string[]) =>
    moves.length ? play(begin(player), moves.join(' ')) : begin(player);

  // How many moves of both sides are left, once it is taken back after none, one, two and so on
  test.each<[Color, (number | undefined)[]]>([
    ['white', [undefined, 0, 0, 2, 2]],
    ['black', [undefined, undefined, 1, 1, 3]],
  ])('%s takes back their last move, and with it whatever came after it', (player, all) => {
    for (const [count, left] of all.entries()) {
      const game = after(player, mate.slice(0, count));
      expect(game.canTakeBack, `after ${count} moves`).toBe(left !== undefined);
      const before = game.takeBack();
      if (left === undefined) {
        expect(before).toBe(game);
        continue;
      }
      expect(before.entries).toEqual([...game.entries, { kind: 'takenBack', ply: left }]);
      expect(seen(before)).toEqual(seen(after(player, mate.slice(0, left))));
      expect(before.turn).toBe('player');
      expect(before.end).toBeUndefined();
    }
  });

  test('goes on up to the first own move, and then the game goes on from there', () => {
    const game = play(begin('white'), 'e2e4 e7e5 g1f3 b8c6').takeBack().takeBack();
    expect(game.canTakeBack).toBe(false);
    expect(seen(play(game, 'd2d4 d7d5'))).toEqual(seen(play(begin('white'), 'd2d4 d7d5')));
  });

  test('after resigning, it is the same', () => {
    const game = play(begin('white'), 'e2e4 e7e5 g1f3 b8c6');
    expect(seen(game.resign().takeBack())).toEqual(seen(play(begin('white'), 'e2e4 e7e5')));
    expect(begin('white').resign().canTakeBack, 'there is no own move').toBe(false);
  });

  test('a position that was taken back does not count as one that comes up again', () => {
    const twice = play(begin('white'), 'g1f3 g8f6 f3g1 f6g8');
    expect(play(twice.takeBack(), 'f3g1 f6g8').end).toBeUndefined();
  });
});

describe('the entries are all there is to a game', () => {
  const game = play(
    play(begin('black'), 'e2e4 e7e5 g1f3 b8c6').takeBack(),
    'g8f6 f3e5 d7d6',
  ).resign();
  /** What is left of it once it was kept somewhere. */
  const entries: Entry[] = JSON.parse(JSON.stringify(game.entries));

  test('the same ones always make the same game', () => {
    expect(seen(Game.of(entries))).toEqual(seen(game));
    expect(Game.of(entries).entries).toEqual(game.entries);
  });

  test('one of a kind that nobody knows stays where it is and changes nothing', () => {
    const unknown = { kind: 'something new', move: 'e2e4', ply: 0 } as unknown as Entry;
    for (let count = 1; count <= entries.length; count++) {
      const known = entries.slice(0, count);
      const mixed = known.flatMap((entry) => [entry, unknown]);
      expect(seen(Game.of(mixed))).toEqual(seen(Game.of(known)));
      expect(Game.of(mixed).entries).toEqual(mixed);
    }
  });

  test('a move that is not possible there does not count', () => {
    const [beginning, first, second] = play(begin('white'), 'e2e4 e7e5').entries;
    const all = [beginning!, first!, first!, second!];
    expect(seen(Game.of(all))).toEqual(seen(play(begin('white'), 'e2e4 e7e5')));
    expect(Game.of(all).entries).toEqual(all);
  });

  test('if the opponent has answered in two windows, the second answer counts for nobody', () => {
    const game = play(begin('white'), 'e2e4 e7e5');
    // The player may have taken their move back in one of them.
    for (const before of [game, game.takeBack()]) {
      const after = Game.of([...before.entries, game.entries.at(-1)!]);
      expect(seen(after)).toEqual(seen(before));
      expect(after.own).toEqual(before.own);
    }
  });

  test('after the end, neither a move nor another end counts', () => {
    const late: Entry[] = [
      { kind: 'move', move: 'g1f3', duration: 1000 },
      { kind: 'end', by: 'abandoned' },
      { kind: 'end', by: 'resignation', winner: 'white' },
    ];
    const resigned = play(begin('white'), 'e2e4 e7e5').resign();
    const mate = play(begin('white'), 'f2f3 e7e5 g2g4 d8h4');
    for (const over of [resigned, mate]) {
      expect(seen(Game.of([...over.entries, ...late]))).toEqual(seen(over));
    }
  });

  test('an abandoned game may be played to its end all the same, in another window', () => {
    const before = play(begin('white'), 'f2f3 e7e5');
    const over = play(before, 'g2g4 d8h4');
    const abandoned: End = { kind: 'end', by: 'abandoned' };
    const [move, mate, end] = over.entries.slice(before.entries.length);
    const all = [...before.entries, abandoned, move!, mate!, end!];
    expect(Game.of(all.slice(0, -3)).end).toEqual(abandoned);
    expect(Game.of(all.slice(0, -2)).end, 'it is not over yet').toEqual(abandoned);
    expect(seen(Game.of(all))).toEqual(seen(over));
  });

  test('a game that was cut off right after the last move is over all the same', () => {
    const { entries: all, end } = play(begin('white'), 'f2f3 e7e5 g2g4 d8h4');
    expect(Game.of(all.slice(0, -1)).end).toEqual(end);
  });
});

describe('a game from a file', () => {
  /** The same position comes up three times, but nobody claims a draw. */
  const file = inFile({}, '1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 5. e4 1-0');

  test('goes on until the file says that it is over', () => {
    const entries = readIn(file, 'black');
    const last = Game.of(entries.filter(({ kind }) => kind !== 'end'));
    expect([last.line.ply, last.end]).toEqual([9, undefined]);
    const game = Game.of(entries);
    expect(game.end).toEqual({ kind: 'end', by: 'elsewhere', winner: 'white' });
    expect([game.isOver, game.turn]).toEqual([true, undefined]);
    expect(game.own.map(({ at }) => entries[at])).toMatchObject(
      ['g8f6', 'f6g8', 'g8f6', 'f6g8'].map((move) => ({ move })),
    );
  });

  test('has the side that the player has chosen last, as strong as they were at first', () => {
    const entries = readIn(file, 'white', 1400);
    const [black, again] = [readIn(file, 'black', 1500), readIn(file, 'white', 1600)];
    const all = [...entries, black.at(-1)!, again.at(-1)!];
    expect(Game.of(entries).own).toHaveLength(5);
    const asBlack = Game.of(all.slice(0, -1));
    expect(asBlack.beginning).toMatchObject({ player: 'black', strength: 1500 });
    expect(asBlack.own.map(({ at }) => at)).toEqual([2, 4, 6, 8]);
    expect(Game.of(all).beginning).toMatchObject({ player: 'white', strength: 1400 });
  });
});
