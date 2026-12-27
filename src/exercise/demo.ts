import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import type { NormalMove } from 'chessops/types';
import { parseSquare, parseUci } from 'chessops/util';
import { Line } from '../board/line';
import type { Mark } from '../board/marks';
import type { Language } from '../i18n/language.svelte';

/** The short example that the board plays before an exercise. The player has White. */
export interface Demo {
  /** The position it begins with. */
  fen: string;
  /**
   * Where that comes from: made for this app, the first moves of a well-known opening, or a pattern
   * so old that it belongs to everyone.
   */
  source: 'own' | 'opening' | 'classic';
  steps: readonly Step[];
  /**
   * What players can ask themselves at every puzzle of the exercise. The demo ends with it, but it
   * makes sense without the demo as well, and says nothing about a single puzzle.
   */
  question: Record<Language, string>;
}

/** What there is to see and to read for a while. */
interface Step {
  /** The move that leads to it, like "e2e4". Without one, the position stays as it is. */
  move?: string;
  /** Arrows like "e2e4" and circles like "e4", separated by blanks. Every arrow starts at a piece. */
  marks?: string;
  text: Record<Language, string>;
}

/** What is on the board during a step. */
interface View {
  line: Line;
  marks: Mark[];
  text: Record<Language, string>;
}

/** A demo while it is on the board. Playbacks never change; every step makes a new one. */
export class Playback {
  private constructor(
    private readonly views: readonly View[],
    private readonly place = 0,
    /** The player has a closer look: nothing goes on by itself any more. */
    private readonly stopped = false,
  ) {}

  static of({ fen, steps, question }: Demo): Playback {
    let line = Line.from(Chess.fromSetup(parseFen(fen).unwrap()).unwrap());
    const views = steps.map(({ move, marks = '', text }) => {
      if (move) line = line.play(parseUci(move) as NormalMove);
      return { line, marks: marks.split(' ').filter(Boolean).map(markOn(line)), text };
    });
    // The last position stays, with everything on it.
    return new Playback([...views, { ...views.at(-1)!, text: question }]);
  }

  get line(): Line {
    return this.view.line;
  }

  get marks(): Mark[] {
    return this.view.marks;
  }

  get text(): Record<Language, string> {
    return this.view.text;
  }

  /** Whether there is no step after this one. */
  get isOver(): boolean {
    return this.place === this.views.length - 1;
  }

  /** Whether the next step comes by itself. */
  get runs(): boolean {
    return !this.stopped && !this.isOver;
  }

  /** What happens next without the player. */
  proceed(): Playback {
    return this.runs ? new Playback(this.views, this.place + 1) : this;
  }

  back(): Playback {
    return this.at(this.place - 1);
  }

  forward(): Playback {
    return this.at(this.place + 1);
  }

  /** The player has a closer look at this step. */
  stop(): Playback {
    return new Playback(this.views, this.place, true);
  }

  /** From the start, and by itself */
  again(): Playback {
    return new Playback(this.views);
  }

  /** The player looks at another step. */
  private at(place: number): Playback {
    return this.views[place] ? new Playback(this.views, place, true) : this;
  }

  private get view(): View {
    return this.views[this.place]!;
  }
}

const markOn =
  ({ position }: Line) =>
  (squares: string): Mark => {
    const [from, to] = [squares.slice(0, 2), squares.slice(2)].map((name) => parseSquare(name));
    if (to === undefined) return { kind: 'circle', square: from! };
    const theirs = position.board.black.has(from!);
    return { kind: 'arrow', from: from!, to, ...(theirs && { theirs }) };
  };
