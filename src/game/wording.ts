import type texts from '../i18n/en/game';
import type { Game } from './game';
import type { Summary } from './summary';

/** Whose turn it is, or how the game has ended. */
export function describeGame({ beginning, end, turn }: Game, t: typeof texts): string {
  const { opponent, player } = beginning;
  let words = turn === 'player' ? t.yourTurn : t.thinks;
  if (end?.by === 'checkmate') words = end.winner === player ? t.won : t.lost;
  // Another version of the app may know more ways to end a game.
  else if (end) words = t[end.by] ?? t.over;
  return words.replace('{n}', `${opponent.number}`);
}

/** That a game from before waits for the player. */
export const describeWaiting = ({ beginning }: Game, t: typeof texts): string =>
  t.waits.replace('{n}', `${beginning.opponent.number}`);

/** What has come of a game for the player, in a word or two. */
export function describeEnd({ beginning, end }: Summary, t: typeof texts): string {
  if (!end) return t.goesOn;
  if (end.winner) return end.winner === beginning.player ? t.isWon : t.isLost;
  return end.by === 'abandoned' ? t.isAbandoned : t.isDrawn;
}
