import type { NormalMove } from 'chessops/types';
import type { Line } from '../board/line';
import type { Finding } from '../engine/engine';
import { CERTAIN, lengthToShow, LONGEST_MATE } from '../why/aftermath';

/** One of the best moves, with how it can go on. The board plays through it. */
interface Preview {
  finding: Finding;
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
    private readonly preview?: Preview,
  ) {}

  static of(line: Line): Study {
    return new Study(line);
  }

  /** What the board shows. */
  get shown(): Line {
    return this.preview?.line ?? this.line;
  }

  /** What the board is in the middle of playing through. */
  get finding(): Finding | undefined {
    return this.preview?.finding;
  }

  get isPlaying(): boolean {
    return this.preview?.isPlaying ?? false;
  }

  /** Of what the engine finds, only the first move is certain. The others are one way it can go on. */
  get isCertain(): boolean {
    return this.shown.ply <= this.line.ply + 1;
  }

  /** Somebody makes a move. If the board was playing, the moves up to there become theirs. */
  play(move: NormalMove): Study {
    let { line } = this;
    for (let ply = line.ply + 1; ply <= this.shown.ply; ply++) {
      line = line.play(this.shown.at(ply).lastMove!);
    }
    return new Study(line.play(move));
  }

  /** The board plays through one of the best moves and shows how it can go on. */
  show(finding: Finding): Study {
    const line = continuation(this.line, finding).forward();
    return new Study(this.line, { finding, line, isPlaying: true });
  }

  /** The board plays the next move. After the last one, it is back where it was. */
  proceed(): Study {
    if (!this.preview?.isPlaying) return this;
    const line = this.preview.line.forward();
    if (line === this.preview.line) return this.stop();
    return new Study(this.line, { ...this.preview, line });
  }

  /** The board is back where it was before it began to play. */
  stop(): Study {
    return new Study(this.line);
  }

  /** Somebody steps through what the board shows. That may lead back to where it was. */
  browse(shown: Line): Study {
    if (!this.preview || shown.ply <= this.line.ply) return this.goTo(shown.ply);
    return new Study(this.line, { ...this.preview, line: shown, isPlaying: false });
  }

  /** The board shows the moves that somebody has made, up to this one. */
  goTo(ply: number): Study {
    return new Study(this.line.at(ply));
  }
}

/** The line with these moves after it, as many as the board shows. */
function continuation(line: Line, { score, moves }: Finding): Line {
  const all = line.followedBy(moves);
  const mate = 'mate' in score ? Math.abs(score.mate) : Infinity;
  if (mate <= LONGEST_MATE && all.last().position.isCheckmate()) return all;
  return line.followedBy(moves.slice(0, lengthToShow(all, CERTAIN)));
}
