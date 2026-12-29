// The open game database of Lichess, https://database.lichess.org/#standard_games
import type { Color } from 'chessops/types';
import { chance } from '../src/engine/chance';
import type { Score } from '../src/engine/engine';
import { unpackedLines } from './lichess';
import { startOfFile } from './source-file';

/** So many bytes hold about 15,000 games that Lichess has looked at. A whole month has 30 GB. */
const START = 64 * 2 ** 20;

/** Where the first games of a month, like "2026-10", lie on this computer. */
export const gamesOf = (month: string): Promise<string> =>
  startOfFile(
    `https://database.lichess.org/standard/lichess_db_standard_rated_${month}.pgn.zst`,
    START,
  );

/** A rated game in which Lichess has looked at every position. Nothing in it says who played. */
export interface Game {
  id: string;
  elo: Record<Color, number>;
  moves: {
    san: string;
    /** What Lichess found in the position after it, for White. Missing where the game is over. */
    score?: Score;
  }[];
}

/** Whoever has less time than that for a game blunders for other reasons, in seconds. */
const LONG_ENOUGH = 180;

/** Reads those games one by one, from the start of a file, except for the fast ones. */
export async function* readGames(file: string): AsyncGenerator<Game> {
  let tags: Record<string, string> = {};
  for await (const line of unpackedLines(file, true)) {
    const [, name, value] = /^\[(\w+) "(.*)"\]$/.exec(line) ?? [];
    if (name) tags[name] = value!;
    if (name || !line) continue;
    // What it says is the time at the start and what every move adds, like "180+2".
    if (parseInt(tags.TimeControl!) >= LONG_ENOUGH && line.includes('[%eval ')) {
      yield {
        id: tags.Site!.split('/').at(-1)!,
        elo: { white: Number(tags.WhiteElo), black: Number(tags.BlackElo) },
        moves: movesOf(line),
      };
    }
    tags = {};
  }
}

/** The moves, each with what Lichess found, like "2. g4?? { [%eval #-1] [%clk 0:09:55] }". */
const movesOf = (line: string): Game['moves'] =>
  [...line.matchAll(/([^\s.]+?)[?!]* \{ ([^}]*) \}/g)].map(([, san, comment]) => {
    const [, mate, value] = /\[%eval (#?)(-?[\d.]+)\]/.exec(comment!) ?? [];
    if (!value) return { san: san! };
    return { san: san!, score: mate ? { mate: +value } : { cp: Math.round(100 * +value) } };
  });

/** From so many points on, a lower chance to win makes a move a blunder at Lichess. */
const BLUNDER = 15;

/** Whoever is so many hundredths of a pawn ahead does not mind losing a mate, nor the other way round. */
const DECIDED = 700;

/** The blunders in a game by the rule of Lichess, each by how many moves come before it. */
export const blundersIn = ({ moves }: Game): number[] =>
  moves.flatMap(({ score: after }, ply) => {
    const before = moves[ply - 1]?.score;
    const side = ply % 2 ? 'black' : 'white';
    return before && after && isBlunder(seenBy(side, before), seenBy(side, after)) ? [ply] : [];
  });

/** Whether it is one, if this is what Lichess found before and after the move, for who made it. */
function isBlunder(before: Score, after: Score): boolean {
  const hadMate = 'mate' in before && before.mate > 0;
  const isMated = 'mate' in after && after.mate < 0;
  if (isMated) return hadMate || ('cp' in before && before.cp >= -DECIDED);
  if (hadMate) return 'cp' in after && after.cp <= DECIDED;
  return 'cp' in before && 'cp' in after && chanceAt(before.cp) - chanceAt(after.cp) >= BLUNDER;
}

/**
 * The winning chances. More than ten pawns do not count here. At Lichess they do, and so they do in
 * `src/review/review.ts`. But then, a seed would no longer draw the same moves.
 */
const chanceAt = (cp: number): number => chance({ cp: Math.max(-1000, Math.min(1000, cp)) });

/** What Lichess found for White, the way a side sees it. */
function seenBy(side: Color, score: Score): Score {
  if (side === 'white') return score;
  return 'mate' in score ? { mate: -score.mate } : { cp: -score.cp };
}
