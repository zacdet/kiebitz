import type { NormalMove } from 'chessops/types';
import { makeUci, parseUci } from 'chessops/util';
import { describe, expect, test } from 'vitest';
import { Line } from '../board/line';
import type { Score } from '../engine/engine';
import { readFinding } from '../why/cases.test-support';
import { play, position } from '../why/play.test-support';
import type { Analysis } from './analyst';
import { Study } from './study';

const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const move = (uci: string) => parseUci(uci) as NormalMove;
const finding = (moves: string, score: Score = { cp: 30 }) => readFinding({ ...score, moves });

const written = (moves: readonly NormalMove[]) => moves.map(makeUci).join(' ');

/** The moves up to the position that the board shows. */
const shown = ({ shown }: Study) => written(shown.first().rest.slice(0, shown.ply));
/** All moves that are there, wherever the board is. */
const all = ({ line }: Study) => written(line.first().rest);

/** Two moves have been made, and the board is back at the first one. */
const study = Study.of(play(start, 'e2e4 e7e5 g1f3').at(1));

test('a move goes into the line, and another one in the middle of it replaces the rest', () => {
  expect(shown(study.play(move('e7e5')))).toBe('e2e4 e7e5');
  expect(study.play(move('e7e5')).line.last().ply, 'the rest stays').toBe(3);

  const other = study.play(move('c7c5'));
  expect(shown(other)).toBe('e2e4 c7c5');
  expect(other.line.last().ply).toBe(2);
});

describe('one of the best moves', () => {
  const sicilian = finding('c7c5 g1f3 d7d6');
  const french = finding('e7e6');
  const known: Analysis = { moves: [sicilian, french], isFinal: false };

  test('plays at once, then goes on by itself, and comes back in the end', () => {
    let now = study.show(sicilian, known);
    expect(shown(now)).toBe('e2e4 c7c5');
    expect(now).toMatchObject({ finding: sicilian, isPlaying: true, isReliable: true });
    // The moves that somebody has made are still there.
    expect(now.line).toBe(study.line);

    now = now.proceed();
    expect(shown(now)).toBe('e2e4 c7c5 g1f3');
    expect(now.isReliable, 'only the first move is').toBe(false);
    now = now.proceed();
    expect(shown(now)).toBe('e2e4 c7c5 g1f3 d7d6');
    expect(now.analysis, 'what is known stays the same up to here').toBe(known);

    now = now.proceed();
    expect(shown(now)).toBe('e2e4');
    expect(now).toMatchObject({ finding: undefined, analysis: undefined, isPlaying: false });
    expect(now.line).toBe(study.line);
  });

  test('waits for whoever steps through it, and ends where they step out of it', () => {
    const second = study.show(sicilian, known).proceed();
    const back = second.browse(second.shown.back());
    expect(shown(back)).toBe('e2e4 c7c5');
    expect(back).toMatchObject({ finding: sicilian, isPlaying: false });
    expect(back.proceed(), 'nothing goes on by itself any more').toBe(back);
    expect(shown(back.browse(back.shown.last()))).toBe('e2e4 c7c5 g1f3 d7d6');

    const out = back.browse(back.shown.back());
    expect(shown(out)).toBe('e2e4');
    expect(out.finding).toBeUndefined();
    expect(shown(back.browse(back.shown.first()))).toBe('');
    // From there, the way forward leads along the moves that somebody has made.
    expect(shown(out.browse(out.shown.last()))).toBe('e2e4 e7e5 g1f3');
  });

  test('waits for whoever touches the board', () => {
    const waiting = study.show(sicilian, known).proceed().pause();
    expect(shown(waiting)).toBe('e2e4 c7c5 g1f3');
    expect(waiting).toMatchObject({ finding: sicilian, isPlaying: false });
    expect(waiting.proceed()).toBe(waiting);
    expect(study.pause(), 'nothing plays by itself here').toBe(study);
  });

  test('gives way to another one, and to a point in the line', () => {
    const playing = study.show(sicilian, known).proceed();
    expect(shown(playing.show(french, known))).toBe('e2e4 e7e6');
    expect(shown(playing.goTo(3))).toBe('e2e4 e7e5 g1f3');
    expect(playing.goTo(3).finding).toBeUndefined();
    expect(shown(playing.stop())).toBe('e2e4');
  });

  test('ends where the engine ends, also if it begins like the moves that somebody has made', () => {
    const same = finding('e7e5 g1f3');
    const longer = Study.of(play(start, 'e2e4 e7e5 g1f3 b8c6 f1b5').at(1));
    const playing = longer.show(same, { moves: [same], isFinal: true });
    expect(shown(playing.browse(playing.shown.last()))).toBe('e2e4 e7e5 g1f3');
    expect(playing.stop().line.last().ply, 'theirs are still there afterwards').toBe(5);
  });

  test('becomes part of the line up to where somebody makes a move of their own', () => {
    const own = study.show(sicilian, known).proceed().play(move('b8c6'));
    expect(shown(own)).toBe('e2e4 c7c5 g1f3 b8c6');
    expect(own.line.last().ply).toBe(4);
    expect(own.finding).toBeUndefined();

    // If it is the move that would have come next, the ones after it still are not theirs.
    const same = study.show(sicilian, known).play(move('g1f3'));
    expect(shown(same)).toBe('e2e4 c7c5 g1f3');
    expect(same.line.last().ply).toBe(3);
  });
});

describe('a game', () => {
  const moves = 'e2e4 e7e5 g1f3 b8c6 f1b5';
  const game = play(start, moves);
  /** The board shows the position after two of its moves. */
  const study = Study.ofGame(game, game.at(2));

  test('comes with all of its moves, and the next of them is only a step forward', () => {
    expect(shown(study)).toBe('e2e4 e7e5');
    expect(all(study)).toBe(moves);
    expect(study.parting).toBeUndefined();
    expect(study.backToGame(), 'nobody has left it').toBe(study);
    const next = study.play(move('g1f3'));
    expect(shown(next)).toBe('e2e4 e7e5 g1f3');
    expect(all(next)).toBe(moves);
    expect(next.parting).toBeUndefined();
  });

  test('is still there after moves that it does not have, wherever the board is', () => {
    const own = study.play(move('f1c4')).play(move('b8c6'));
    expect(all(own)).toBe('e2e4 e7e5 f1c4 b8c6');
    expect(own.parting, 'the moves after these are somebody’s own').toBe(2);
    for (const ply of [0, 2, 4]) {
      const back = own.goTo(ply).backToGame();
      expect(shown(back)).toBe('e2e4 e7e5');
      expect(all(back)).toBe(moves);
      expect(back.parting).toBeUndefined();
    }
  });

  test('is back with all of its moves as soon as somebody makes the one that it goes on with', () => {
    const own = study.play(move('f1c4')).play(move('b8c6'));
    const back = own.goTo(2).play(move('g1f3'));
    expect(shown(back)).toBe('e2e4 e7e5 g1f3');
    expect(all(back)).toBe(moves);
  });

  test('can go on after its end', () => {
    const own = Study.ofGame(game, game).play(move('a7a6'));
    expect(all(own)).toBe(`${moves} a7a6`);
    expect(own.parting).toBe(5);
    expect(shown(own.backToGame())).toBe(moves);
  });

  test('can begin with moves that somebody else has shown, as if they were own ones', () => {
    // What comes after the one on the board has not been shown.
    const other = play(start, 'e2e4 e7e5 d2d4 e5d4 d1d4').at(4);
    const own = Study.ofGame(game, other);
    expect(all(own)).toBe('e2e4 e7e5 d2d4 e5d4');
    expect(shown(own)).toBe('e2e4 e7e5 d2d4 e5d4');
    expect(own.parting).toBe(2);
    expect(shown(own.backToGame())).toBe('e2e4 e7e5');

    const asPlayed = Study.ofGame(game, other.at(1));
    expect(shown(asPlayed)).toBe('e2e4');
    expect(all(asPlayed)).toBe(moves);
  });

  test('stays while the board plays through one of the best moves', () => {
    const known: Analysis = { moves: [finding('d2d4 e5d4 d1d4')], isFinal: true };
    const own = study.play(move('f1c4'));
    let now = own.show(finding('b8c6 d2d3 g8f6'), known);
    const steps = [
      now,
      (now = now.proceed()),
      (now = now.pause()),
      (now = now.browse(now.shown.back())),
      now.stop(),
    ];
    for (const step of steps) {
      expect(all(step), 'these moves are not on the board to stay').toBe('e2e4 e7e5 f1c4');
      expect(step.parting).toBe(2);
      const back = step.backToGame();
      expect(shown(back)).toBe('e2e4 e7e5');
      expect(all(back)).toBe(moves);
      expect(back.finding).toBeUndefined();
    }

    // As soon as somebody goes on from there, the moves up to there are theirs.
    const further = study.show(known.moves[0]!, known).proceed().play(move('g1f3'));
    expect(all(further)).toBe('e2e4 e7e5 d2d4 e5d4 g1f3');
    expect(further.parting).toBe(2);
    // Unless the game has gone on like this as well.
    const same = study.show(finding('g1f3'), known).play(move('b8c6'));
    expect(shown(same)).toBe('e2e4 e7e5 g1f3 b8c6');
    expect(all(same)).toBe(moves);
  });
});

test('without a game, there is none to go back to', () => {
  const other = study.play(move('c7c5'));
  expect(other.parting).toBeUndefined();
  expect(other.backToGame()).toBe(other);
});

describe('it can go on for so long:', () => {
  /** What the board has shown when it is about to come back. */
  function playedThrough(fen: string, moves: string, score?: Score): string {
    const only = finding(moves, score);
    let now = Study.of(Line.from(position(fen))).show(only, { moves: [only], isFinal: true });
    let latest = now;
    while (now.finding) [latest, now] = [now, now.proceed()];
    return shown(latest);
  }

  test('six half-moves', () => {
    const moves = 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1h1';
    expect(playedThrough(start, moves)).toBe('e2e4 e7e5 g1f3 b8c6 f1b5 a7a6');
  });

  test('or until an exchange is over', () => {
    const exchange = 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6 d7c6 f3e5';
    expect(playedThrough(start, `${exchange} d8d4 e5f3 d4e4`)).toBe(exchange);
  });

  test('or until mate', () => {
    // From https://lichess.org/training/pg9OI
    const fen = 'r6r/p1q2ppp/3bpkn1/3p4/B2P4/2P2N2/PP3PPP/R1BK3R w - - 5 15';
    const moves = 'c1g5 f6f5 a4c2 f5g4 h2h3 g4h5 g2g4';
    expect(playedThrough(fen, moves, { mate: 4 })).toBe(moves);
  });

  describe('with a rook against a bare king, where nothing is ever taken,', () => {
    // Black is to move, and this is how the engine goes on from there.
    const fen = '3k4/1R6/3K4/8/8/8/8/8 b - - 0 1';
    const moves = 'd8e8 b7a7 e8f8 d6e6 f8g8 e6f6 g8h8 f6g6 h8g8 a7a8';

    test('until mate as well, also if the side to move cannot avoid it', () => {
      expect(playedThrough(fen, moves, { mate: -5 })).toBe(moves);
    });

    test('only six half-moves if the mate is further away, for both sides', () => {
      const white = playedThrough('3k4/1R6/8/3K4/8/8/8/8 w - - 0 1', `d5d6 ${moves}`, { mate: 6 });
      expect(white).toBe('d5d6 d8e8 b7a7 e8f8 d6e6 f8g8');
      const before = '8/1R1k4/8/3K4/8/8/8/8 b - - 0 1';
      const black = playedThrough(before, `d7d8 d5d6 ${moves}`, { mate: -6 });
      expect(black).toBe('d7d8 d5d6 d8e8 b7a7 e8f8 d6e6');
    });

    test('only six half-moves if the engine does not show the mate itself', () => {
      const cutOff = moves.slice(0, moves.lastIndexOf(' '));
      expect(playedThrough(fen, cutOff, { mate: -5 })).toBe('d8e8 b7a7 e8f8 d6e6 f8g8 e6f6');
    });
  });
});
