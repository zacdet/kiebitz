import { opposite } from 'chessops/util';
import type { WriteDate } from '../i18n/date';
import type eloTexts from '../i18n/en/elo';
import type texts from '../i18n/en/game';
import type { Beginning, End } from './entry';
import type { Game } from './game';
import { endForPlayer, type Summary } from './summary';

/** A line in a row of a list: what stands at its left, and maybe something at its right. */
export type RowLine = [left: string, right?: string];

/** Whom the player has against them: an opponent or, in a game from a file, whoever it names. */
export function describeOpponent({ player, opponent, source }: Beginning, t: typeof texts): string {
  if (opponent) return `${t.opponent} ${opponent.number}`;
  const side = opposite(player);
  return source[side] ?? t[side];
}

/** Whose turn it is, or how the game has ended once that is certain. */
export function describeGame({ beginning, end, isOver, turn }: Game, t: typeof texts): string {
  const { opponent, player } = beginning;
  const over = isOver ? end : undefined;
  if (!opponent) return over ? describeEndElsewhere(beginning, over, t) : t.goesOn;
  let words = turn === 'player' ? t.yourTurn : t.thinks;
  if (over?.by === 'checkmate') words = over.winner === player ? t.won : t.lost;
  // Another version of the app may know more ways to end a game.
  else if (over) words = t[over.by] ?? t.over;
  return words.replace('{n}', `${opponent.number}`);
}

/** The same for a game from a file. All that it says may be who has won. */
function describeEndElsewhere({ player }: Beginning, { by, winner }: End, t: typeof texts): string {
  const isMate = by === 'checkmate';
  if (!isMate && !winner) return t[by] ?? t.over;
  if (winner === player) return isMate ? t.won : t.wonElsewhere;
  return isMate ? t.mated : t.lostElsewhere;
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

/** What the page of a game is called that somebody plays or has just played. */
export const nameGame = ({ beginning }: Game, t: typeof texts): string =>
  t.against.replace('{n}', `${beginning.opponent?.number}`);

/** That a game from before waits for the player. */
export const describeWaiting = ({ beginning }: Game, t: typeof texts): string =>
  t.waits.replace('{n}', `${beginning.opponent?.number}`);

/** What has come of a game for the player, in a word or two. */
export function describeEnd(game: Summary, t: typeof texts): string {
  const words = { won: t.isWon, drawn: t.isDrawn, lost: t.isLost, abandoned: t.isAbandoned };
  const end = endForPlayer(game);
  return end ? words[end] : t.goesOn;
}

/** When it was played. That is not when it came out of a file, which may not say so. */
export function describeTime({ beginning, time }: Summary, writeDate: WriteDate): string {
  const { source } = beginning;
  const date = source ? source.date : new Date(time).toISOString();
  return date ? writeDate(date) : '';
}

/** What `GameRow.svelte` says about a game */
export interface RowTexts {
  name: string;
  small: string;
  aside: string;
}

/**
 * What a row of the new look says about a game: whom it was against, when it was and with what, what
 * else there is to say, and how it has ended.
 */
export function rowOf(
  game: Summary,
  t: typeof texts,
  writeDate: WriteDate,
  note?: string,
): RowTexts {
  const small = [describeTime(game, writeDate), t[game.beginning.player], note];
  return {
    name: describeOpponent(game.beginning, t),
    small: small.filter(Boolean).join(' · '),
    aside: describeEnd(game, t),
  };
}
