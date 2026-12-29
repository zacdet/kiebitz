import type eloTexts from '../i18n/en/elo';
import type texts from '../i18n/en/game';
import type { Game } from './game';
import { endForPlayer, type Summary } from './summary';

/** A line in a row of a list: what stands at its left, and maybe something at its right. */
export type RowLine = [left: string, right?: string];

/** Whose turn it is, or how the game has ended once that is certain. */
export function describeGame({ beginning, end, isOver, turn }: Game, t: typeof texts): string {
  const { opponent, player } = beginning;
  const over = isOver ? end : undefined;
  let words = turn === 'player' ? t.yourTurn : t.thinks;
  if (over?.by === 'checkmate') words = over.winner === player ? t.won : t.lost;
  // Another version of the app may know more ways to end a game.
  else if (over) words = t[over.by] ?? t.over;
  return words.replace('{n}', `${opponent.number}`);
}

/**
 * What to know about the opponents before choosing one. The easiest one suits whoever begins, and
 * then how strong they get says more.
 */
export const describeOpponents = (
  suitable: number,
  t: typeof texts,
  elo: typeof eloTexts,
): string => (suitable > 1 ? elo.suits.replace('{n}', `${suitable}`) : t.opponents);

/** That a game from before waits for the player. */
export const describeWaiting = ({ beginning }: Game, t: typeof texts): string =>
  t.waits.replace('{n}', `${beginning.opponent.number}`);

/** What has come of a game for the player, in a word or two. */
export function describeEnd(game: Summary, t: typeof texts): string {
  const words = { won: t.isWon, drawn: t.isDrawn, lost: t.isLost, abandoned: t.isAbandoned };
  const end = endForPlayer(game);
  return end ? words[end] : t.goesOn;
}
