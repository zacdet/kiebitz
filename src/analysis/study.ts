import type { NormalMove } from 'chessops/types';
import { moveEquals } from 'chessops/util';
import type { Line } from '../board/line';
import type { Finding } from '../engine/engine';
import { continuation } from '../why/aftermath';
import type { Analysis } from './analyst';

/** One of the best moves, with how it can go on. The board plays through it. */
interface Preview {
  finding: Finding;
  /** What was known when it began. */
  analysis: Analysis;
  /** The moves up to here, then those of the finding, and how many of them are on the board. */
  line: Line;
  /** It goes on by itself. */
  isPlaying: boolean;
}

/** What is on the analysis board. It never changes; every step makes a new one. */
export class Study {
  private constructor(
    /** The moves that somebody has made, and the point in them that it is about. */
    readonly line: Line,
    /** The game that they began with, if it was one. */
    private readonly game?: Line,
    private readonly preview?: Preview,
  ) {}

  static of(line: Line): Study {
    return new Study(line);
  }

  /**
   * All moves of a game, with the position on the board that this line has there. If it has got there
   * by other moves than the game, these count as somebody's own.
   */
  static ofGame(game: Line, shown: Line): Study {
    const moves = shown.first().rest.slice(0, shown.ply);
    return new Study(
      moves.reduce((line, move) => line.play(move), game.first()),
      game,
    );
  }

  /** After so many moves, somebody has left the game. Without one there is no such place. */
  get parting(): number | undefined {
    if (!this.game) return undefined;
    const moves = this.game.first().rest;
    const parting = this.line.first().rest.findIndex((move, i) => {
      const played = moves[i];
      return !played || !moveEquals(move, played);
    });
    return parting < 0 ? undefined : parting;
  }

  /** The game is back, at the place where somebody has left it. */
  backToGame(): Study {
    const { game, parting } = this;
    return game && parting !== undefined ? new Study(game.at(parting), game) : this;
  }

  /** What the board shows. */
  get shown(): Line {
    return this.preview?.line ?? this.line;
  }

  /** What the board is in the middle of playing through. */
  get finding(): Finding | undefined {
    return this.preview?.finding;
  }

  /** What was known when that began. Until the board is back, nothing about it changes. */
  get analysis(): Analysis | undefined {
    return this.preview?.analysis;
  }

  get isPlaying(): boolean {
    return this.preview?.isPlaying ?? false;
  }

  /** Of what the engine finds, only the first move is. The others are one way it can go on. */
  get isReliable(): boolean {
    return this.shown.ply <= this.line.ply + 1;
  }

  /** Somebody makes a move. If the board was playing, the moves up to there become theirs. */
  play(move: NormalMove): Study {
    let { line } = this;
    for (let ply = line.ply + 1; ply <= this.shown.ply; ply++) {
      line = line.play(this.shown.at(ply).lastMove!);
    }
    const next = this.with(line.play(move));
    // Whoever makes the move that the game goes on with has all of its moves again.
    const { game } = this;
    return game && next.parting === undefined ? this.with(game.at(next.line.ply)) : next;
  }

  /** The board plays through one of the best moves that are known, and shows how it can go on. */
  show(finding: Finding, analysis: Analysis): Study {
    // Theirs may begin with the same moves, and go on after them.
    const line = continuation(this.line.withoutRest(), finding).forward();
    return this.with(this.line, { finding, analysis, line, isPlaying: true });
  }

  /** The board plays the next move. After the last one, it is back where it was. */
  proceed(): Study {
    if (!this.preview?.isPlaying) return this;
    const line = this.preview.line.forward();
    if (line === this.preview.line) return this.stop();
    return this.with(this.line, { ...this.preview, line });
  }

  /** The board stops where it is, for whoever wants to move a piece or to draw. */
  pause(): Study {
    if (!this.preview?.isPlaying) return this;
    return this.with(this.line, { ...this.preview, isPlaying: false });
  }

  /** The board is back where it was before it began to play. */
  stop(): Study {
    return this.with(this.line);
  }

  /** Somebody steps through what the board shows. That may lead back to where it was. */
  browse(shown: Line): Study {
    if (!this.preview || shown.ply <= this.line.ply) return this.goTo(shown.ply);
    return this.with(this.line, { ...this.preview, line: shown, isPlaying: false });
  }

  /** The board shows the moves that somebody has made, up to this one. */
  goTo(ply: number): Study {
    return this.with(this.line.at(ply));
  }

  /** The same game, if it was one. */
  private with(line: Line, preview?: Preview): Study {
    return new Study(line, this.game, preview);
  }
}
