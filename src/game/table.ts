import type { NormalMove } from 'chessops/types';
import type { SharedEngine } from '../engine/engine';
import type { Games } from '../progress/games';
import type { Game } from './game';
import { keptGame } from './kept';
import { Playing, type Scene } from './playing';
import { isUnfinished, summarize, type Summary } from './summary';

/** What there is to see of the game on the table. */
export interface View extends Scene {
  /** The id of the game. */
  id: string;
  /** It is from before, and nothing happens until the player goes on with it. */
  isWaiting: boolean;
}

/**
 * Where the player sits down to play. There is one game at most, and every step in it is kept at
 * once. So it is still there when the app starts again, or in another window.
 */
export class Table {
  /** The game that goes on here, or that has just ended. */
  private playing: Playing | undefined;
  private id = '';
  /** So many of its entries are kept already. */
  private kept = 0;
  /** If there is none, the first of these waits for the player. */
  private unfinished: readonly Unfinished[] = [];
  /** If the player looks at something else, nothing goes on. */
  private isTaken = false;

  constructor(
    private readonly games: Games,
    private readonly engine: SharedEngine,
    private readonly onchange: (view: View | undefined) => void,
  ) {}

  /**
   * Looks at what has happened since: the game here may have gone on in another window. If there is
   * none here, it looks for the games that are not over yet, and the latest one waits. Whoever has
   * just asked for the list of all games hands it over, so that nobody has to ask twice.
   */
  async look(list?: ReturnType<Games['list']>): Promise<void> {
    const { id, playing, unfinished } = this;
    if (playing) {
      const game = await keptGame(this.games, id);
      if (this.playing === playing) {
        const kept = game?.entries.length ?? 0;
        if (kept > playing.game.entries.length) this.put(id, game!, kept);
        return;
      }
    } else {
      const { games, isAll } = await (list ?? this.games.list());
      const found = await this.findUnfinished(games);
      if (!this.playing && this.unfinished === unfinished) {
        // If some are missing, the one that has waited still does.
        if (isAll) this.wait(found);
        return;
      }
    }
    // The player has decided meanwhile, so now it is about something else.
    await this.look();
  }

  /**
   * Whoever has practised since the game here was over is done with it. That does not go for what
   * lies in the future: it is from before, when the clock was wrong.
   */
  async makeRoom(practised: readonly { time: number }[]): Promise<void> {
    const { id, playing } = this;
    if (!playing?.game.isOver) return;
    const [here] = summarize(await this.games.entriesOf(id));
    const now = Date.now();
    // By now, the player may have taken it up again, here or in another window.
    const isDone = here?.end && practised.some(({ time }) => time > here.latest && time <= now);
    if (isDone && this.playing === playing) this.clear();
  }

  /** The player is there from now on, until `leave`. */
  sitDown(): void {
    this.isTaken = true;
    this.playing?.start();
  }

  leave(): void {
    this.isTaken = false;
    this.playing?.leave();
  }

  begin(id: string, game: Game): void {
    this.put(id, game, 0);
  }

  /** The player goes on with the game that has waited for them. */
  goOn(): void {
    const { id, game } = this.unfinished[0]!;
    this.put(id, game, game.entries.length);
  }

  /**
   * The player wants another game instead of the one that has waited for them. If there are more, the
   * next one waits: nobody has asked about it so far.
   */
  abandon(): void {
    const [first, ...others] = this.unfinished;
    const { id, game } = first!;
    // The game may have stopped at a draw. Then the board has already ended it.
    void this.games.record(id, [game.end ?? { kind: 'end', by: 'abandoned' }]);
    this.wait(others);
  }

  /** From now on there is no game, until the player begins another one. */
  clear(): void {
    this.playing?.leave();
    this.playing = undefined;
    this.wait([]);
  }

  play(move: NormalMove): void {
    this.playing!.play(move);
  }

  takeBack(): void {
    this.playing!.takeBack();
  }

  resign(): void {
    this.playing!.resign();
  }

  hint(): void {
    this.playing!.hint();
  }

  reveal(): void {
    this.playing!.reveal();
  }

  playBest(): void {
    this.playing!.playBest();
  }

  stay(): void {
    this.playing!.stay();
  }

  /** The opponent tries once more to move, after it could not. */
  retry(): void {
    this.playing!.retry();
  }

  /** From now on it is about this game. So many of its entries are kept already. */
  private put(id: string, game: Game, kept: number): void {
    this.playing?.leave();
    this.id = id;
    this.kept = kept;
    this.unfinished = [];
    this.playing = new Playing(game, this.engine, (scene) => {
      const { entries } = scene.game;
      if (entries.length > this.kept) void this.games.record(id, entries.slice(this.kept));
      this.kept = entries.length;
      this.onchange({ ...scene, id, isWaiting: false });
    });
    if (this.isTaken) this.playing.start();
  }

  /** The first of these games waits for the player, if there is one. */
  private wait(unfinished: readonly Unfinished[]): void {
    this.unfinished = unfinished;
    const first = unfinished[0];
    const still = { isStuck: false, canTakeBack: false };
    this.onchange(first && { ...first, ...still, isWaiting: true });
  }

  /** The games in this list that are not over yet. */
  private async findUnfinished(list: readonly Summary[]): Promise<Unfinished[]> {
    const found: Unfinished[] = [];
    for (const { id } of list.filter(isUnfinished)) {
      const game = await keptGame(this.games, id);
      if (game && !game.isOver) found.push({ id, game });
    }
    return found;
  }
}

interface Unfinished {
  id: string;
  game: Game;
}
