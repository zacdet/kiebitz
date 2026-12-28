import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeBoardFen } from 'chessops/fen';
import { cases } from '../../e2e/support/cases';
import { playSolution } from '../../e2e/support/own-puzzles';
import { areaByThemes } from '../../src/exercise/puzzle';
import texts from '../../src/i18n/en/aftermath';
import exercise from '../../src/i18n/en/exercise';
import reasons from '../../src/i18n/en/why';
import { toFile } from '../../src/progress/file';
import { gameUpTo, readFinding, saidAbout, type Case } from '../../src/why/cases.test-support';
import { sentence } from '../../src/why/sentence';
import type { App, Mac } from './app';

/**
 * Wrong moves of which it is known what follows them, at puzzles that the app has itself. The
 * easiest one comes first, as in “Your mistakes”. The first one has a reason that is certain, the
 * other one has none.
 */
const knownMoves = ['W5U35', 'MW8M6'].map((id) => cases.find(({ puzzle }) => puzzle.id === id)!);

/** Begins a round with these puzzles, as ones that the player missed long ago. */
export async function repeatKnown(mac: Mac, app: App): Promise<Case[]> {
  const missed = knownMoves.map(({ puzzle: { id, rating, deviation, themes } }) => ({
    version: 1,
    id: `missed-${id}`,
    device: 'test',
    time: 0,
    // What is missed in free solving does not come back.
    kind: 'mixed',
    round: 'the first',
    puzzle: { id, rating, deviation, area: areaByThemes(themes.split(' ')) },
    solved: false,
    duration: 5000,
  }));
  const file = join(mac.home, 'missed.json');
  writeFileSync(file, toFile(missed));
  await app.toProfile();
  await app.click('In total: ');
  await app.pickNext(file);
  await app.click('Read in a file');
  await app.shows(`New results: ${missed.length}`);
  await app.click('Freibauer');
  await app.click('Practise');
  await app.click('Repeat');
  return knownMoves;
}

/** Plays the puzzle on the board until it is the player's turn to make the wrong move. */
export async function playUpTo(app: App, known: Case) {
  const { puzzle, ply, wrong, after, cost } = known;
  const failed = gameUpTo(known);
  const { position } = failed.back();
  const player = app.playerOf(position.turn);
  // The last move before it is the opponent's.
  const right = puzzle.moves.split(' ').slice(0, ply - 1);
  if (right.length > 0) await playSolution({ ...puzzle, moves: right.join(' ') }, player);
  await player.sees(makeBoardFen(position.board));
  const [reply] = readFinding(after).moves;
  return {
    playIt: () => player.move(wrong.slice(0, 2), wrong.slice(2)),
    /** Waits for the same reply on the board as in a browser, and for what the move costs. */
    async seesReply() {
      await app.shows(texts.reply);
      await player.sees(makeBoardFen(failed.play(reply!).position.board));
      await app.shows(texts[cost!]);
    },
    /**
     * Waits until the board is back before the wrong move, has the solution shown, and waits for what
     * the app says there.
     */
    async seesReason() {
      await player.sees(makeBoardFen(position.board));
      await app.shows(exercise.findBetter);
      await app.showSolution();
      await app.shows(sentence(saidAbout(known)!, reasons));
    },
  };
}
