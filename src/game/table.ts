import type { NormalMove } from 'chessops/types';
import type { ComparingEngine } from '../engine/engine';
import type { Games } from '../progress/games';
import type { Game } from './game';
import { keptGame } from './kept';
import { opponents } from './opponents';
import { Playing, type Scene } from './playing';

/** What there is to see of the game on the table. */
export interface View extends Scene {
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
  private unfinished: readonly { id: string; game: Game }[] = [];
  /** If the player looks at something else, nothing goes on. */
  private isTaken = false;

  constructor(
    private readonly games: Games,
    private readonly engine: ComparingEngine,
    private readonly onchange: (view: View | undefined) => void,
  ) {}

  /**
   * Looks at what has happened since: the game here may have gone on in another window. If there is
   * none here, it looks for the games that are not over yet, and the latest one waits.
   */
  async look(): Promise<void> {
    const { id, playing, unfinished } = this;
    if (playing) {
      const game = await keptGame(this.games, id);
      if (!game || game.entries.length <= playing.game.entries.length) return;
      if (this.playing === playing) this.put(id, game, game.entries.length);
      return;
    }
    const found: { id: string; game: Game }[] = [];
    for (const { id, beginning, end } of await this.games.list()) {
      // A newer version of the app may have more opponents than this one.
      if (end || !opponents[beginning.opponent.number - 1]) continue;
      const game = await keptGame(this.games, id);
      if (game && !game.end) found.push({ id, game });
    }
    // The player may have decided meanwhile.
    if (this.playing || this.unfinished !== unfinished) return;
    this.unfinished = found;
    const game = found[0]?.game;
    this.onchange(game && { game, isStuck: false, isWaiting: true });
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

  /** The player wants another game instead of those that are not over yet. */
  abandon(): void {
    for (const { id } of this.unfinished) {
      void this.games.record(id, [{ kind: 'end', by: 'abandoned' }]);
    }
    this.clear();
  }

  /** From now on there is no game, until the player begins another one. */
  clear(): void {
    this.playing?.leave();
    this.playing = undefined;
    this.unfinished = [];
    this.onchange(undefined);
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
      this.onchange({ ...scene, isWaiting: false });
    });
    if (this.isTaken) this.playing.start();
  }
}
