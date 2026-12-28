/**
 * Plays the games in src/game/cases.json again. That is needed when the engine or the opponents
 * change, because they make other moves then. The player is somebody who loses fast, and the script
 * looks for a lot with which that happens.
 */
import { makeUci } from 'chessops/util';
import type { ComparingEngine } from '../src/engine/engine';
import { beginGame } from '../src/game/begin';
import type { Case } from '../src/game/cases.test-support';
import type { Game } from '../src/game/game';
import { move } from '../src/game/game.test-support';
import { opponents, reply } from '../src/game/opponents';
import { lot } from '../src/session/lot';
import { renew } from './cases';

/** With these moves, the player allows a mate at once. */
const worst = { white: ['f2f3', 'g2g4'], black: ['f7f6', 'g7g5'] };

/** One game goes on after the opening, but not for long, because a browser test plays it as well. */
const long = { from: 10, to: 16 };

await renew<Case>('src/game/cases.json', async (one, engine) => {
  const isLong = one.moves.split(' ').length >= long.from;
  // A browser test can only draw the same byte again and again, so a lot is one of these.
  for (let byte = 0; byte < 256; byte++) {
    const gameLot = byte.toString(16).padStart(2, '0').repeat(16);
    const game = await playOut(one, gameLot, engine, isLong);
    if (game.end && (!isLong || game.line.ply >= long.from)) {
      return { ...one, lot: gameLot, moves: movesOf(game) };
    }
  }
  throw new Error(`Opponent ${one.opponent} never gives mate in time`);
});

/** Plays until the end, or until it takes too long. */
async function playOut(
  { opponent, player }: Case,
  gameLot: string,
  engine: ComparingEngine,
  isLong: boolean,
): Promise<Game> {
  let game = beginGame({ opponent, colour: player }, gameLot, 1500);
  const plan = [...worst[player]];
  while (!game.end && game.line.ply < long.to) {
    const { line, turn } = game;
    if (turn === 'opponent') {
      game = game.play((await reply(opponents[opponent - 1]!, line, gameLot, engine))!, 0);
    } else if (isLong) {
      const all = movesIn(game);
      game = game.play(move(all[Math.floor(lot(`${gameLot} ${line.ply}`) * all.length)]!), 0);
    } else if (plan.length > 0) game = game.play(move(plan.shift()!), 0);
    else break;
  }
  return game;
}

/** Everything that the side to move could do. Nobody gets a new queen that early. */
function movesIn({ line }: Game): string[] {
  return [...line.position.allDests()].flatMap(([from, squares]) =>
    [...squares].map((to) => makeUci({ from, to })),
  );
}

function movesOf({ entries }: Game): string {
  return entries.flatMap((entry) => (entry.kind === 'move' ? [entry.move] : [])).join(' ');
}
