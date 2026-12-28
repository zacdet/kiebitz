import { setTimeout as wait } from 'node:timers/promises';
import { INITIAL_FEN, makeBoardFen } from 'chessops/fen';
import { games } from '../../e2e/support/game';
import texts from '../../src/i18n/en/aftermath';
import game from '../../src/i18n/en/game';
import halt from '../../src/i18n/en/halt';
import { play as playLine } from '../../src/why/play.test-support';
import { test } from './app';
import { playUpTo, repeatKnown } from './known-moves';

test('wrong moves get reply and reason, even after a break of 90 seconds', async ({ mac }) => {
  // Most of it is waiting.
  test.slow();
  const app = await mac.start();
  const [before, after] = await repeatKnown(mac, app);
  const first = await playUpTo(app, before!);
  await first.playIt();
  await first.seesReply();
  await first.seesReason();
  await app.click('Next puzzle');

  // The engine is running by now. It has to come back together with the player.
  const second = await playUpTo(app, after!);
  const pause = wait(90_000);
  await app.cover(true);
  await pause;
  await app.cover(false);
  await second.playIt();
  await second.seesReply();
  await second.seesReason();
});

test('a game stops after a blunder, and goes on with a better move', async ({ mac }) => {
  const app = await mac.start();
  // White lets the opponent give mate, as fast as possible.
  const lost = games.find(({ player }) => player === 'white')!;
  const [first, reply, blunder, mate] = lost.moves.split(' ');
  const player = await app.beginGame(lost);
  const play = (uci: string) => player.move(uci.slice(0, 2), uci.slice(2));
  const after = (moves: string) => makeBoardFen(playLine(INITIAL_FEN, moves).last().position.board);
  const before = `${first} ${reply}`;
  await play(first!);
  await player.sees(after(before));
  await play(blunder!);
  await app.shows(halt.blunder);
  await player.sees(after(`${before} ${blunder} ${mate}`));
  await app.shows(texts.mate);
  await app.shows(halt.search);
  await player.sees(after(before));
  await play('e2e4');
  await app.shows(game.yourTurn);
});
