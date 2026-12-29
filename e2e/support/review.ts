import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import type { Color } from 'chessops/types';
import { makeUci } from 'chessops/util';
import { NODES } from '../../src/engine/engine';
import { shortId, type KeptEntry } from '../../src/game/entry';
import { evaluationsOf } from '../../src/game/evaluation';
import type { Game } from '../../src/game/game';
import { allMoves, begin, move, play } from '../../src/game/game.test-support';
import { OPPONENTS_VERSION } from '../../src/game/opponents';
import { toFile } from '../../src/progress/file';
import { foundIn, lineOf, type Case } from '../../src/review/cases.test-support';
import { TWICE } from '../../src/why/ask';
import { readIn } from './progress';

const cases: Case[] = JSON.parse(readFileSync('src/review/cases.json', 'utf8'));

const caseOf = (id: string): Case => cases.find(({ game }) => game === id)!;

/**
 * A game from Lichess as it is kept once somebody has looked at its review: nobody has to ask the
 * engine about it any more. In every position, it has found the score that Lichess names, but some
 * move or other. Unless a test needs a certain game, it is one that gets as far as the endgame, with
 * blunders of both sides.
 */
export function reviewedGame(player: Color, id = 'd8FcsQWQ'): Game {
  const fromLichess = caseOf(id);
  const found = foundIn(fromLichess);
  const all = lineOf(fromLichess)
    .steps()
    // Once a game is over, nobody asks the engine about its last position.
    .filter(({ position }) => !position.isEnd())
    .map((ask) => {
      const played = ask.rest[0] && makeUci(ask.rest[0]);
      // Now and then, there is only one move.
      const some = allMoves(ask.position).find((one) => one !== played) ?? played!;
      return { ask, finding: { score: { cp: 0 }, ...found(ask), moves: [move(some)] } };
    });
  return [NODES, TWICE].reduce(
    (game, nodes) =>
      evaluationsOf(all.map((one) => ({ ...one, nodes }))).reduce(
        (game, evaluation) => game.note(evaluation),
        game,
      ),
    play(begin(player), fromLichess.moves).resign(),
  );
}

/**
 * Another one, of 40 moves for each side, that no engine has looked at so far. More of them were wrong
 * than in most games.
 */
export const unseenGame = (): Game =>
  play(
    begin('white', { opponent: { number: 5, version: OPPONENTS_VERSION } }),
    caseOf('iTDDjZFj').moves,
  ).resign();

/** Brings this game in a file, as the only one, and opens its page. */
export async function openGame(page: Page, game: Game): Promise<void> {
  await bringGame(page, game);
  await page.goto('./#games/one');
  await skipRest(page);
}

/**
 * Before the review of a game asks the engine for anything, it rests for a second. The clock of the
 * page jumps over that, so the test has to install it first.
 */
export async function skipRest(page: Page): Promise<void> {
  await page.getByRole('slider').waitFor();
  await page.clock.fastForward(1000);
}

/** Reads a file with nothing but this game in. After that, the page for progress is open. */
export async function bringGame(page: Page, game: Game): Promise<void> {
  await page.clock.install();
  await page.goto('./#progress');
  await readIn(page, toFile([], keptAs('one', game)));
  // In every language, the number comes last.
  await expect(page.getByRole('status')).toHaveText(/: 1$/);
}

/** The entries of a game the way they are kept, one every second from this time on. */
export function keptAs(
  id: string,
  { entries }: Game,
  began = Date.parse('2026-01-01T12:00:00Z'),
): KeptEntry[] {
  const idOf = (i: number) => `${i} of ${id}`;
  return entries.map((entry, i) => ({
    ...entry,
    ...(i > 0 && { after: shortId(idOf(i - 1)) }),
    version: 1 as const,
    id: idOf(i),
    game: id,
    device: 'another one',
    time: began + i * 1000,
  })) as KeptEntry[];
}
