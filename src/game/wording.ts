import type texts from '../i18n/en/game';
import type { Game } from './game';

/** Whose turn it is, or how the game has ended. */
export function describeGame({ beginning, end, turn }: Game, t: typeof texts): string {
  const { opponent, player } = beginning;
  let words = turn === 'player' ? t.yourTurn : t.thinks;
  if (end?.by === 'checkmate') words = end.winner === player ? t.won : t.lost;
  else if (end) words = t[end.by];
  return words.replace('{n}', `${opponent.number}`);
}
