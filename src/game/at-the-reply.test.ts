import { makeUci } from 'chessops/util';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Line } from '../board/line';
import type { Mark } from '../board/marks';
import { drawn } from '../board/marks.test-support';
import { Attempt } from '../exercise/attempt';
import { askInstead } from '../exercise/instead';
import { Solving } from '../exercise/solving';
import de from '../i18n/de/why';
import { Reviewing, type OwnBlunder } from '../review/reviewing';
import { engineFor, lineOf, twoReplies } from '../why/blunders.test-support';
import type { Reason } from '../why/reason';
import { sentence } from '../why/sentence';
import { pastBlundersIn } from './blunders';
import { Game } from './game';
import { begin, engineThatSearches, kept, move, play } from './game.test-support';
import { Halting } from './halting';
import { Playing } from './playing';

// The engine looks twice, and the opponent may win the same with two different replies. The board
// shows the one that it has found first. So the arrows have to go with that one, wherever the app
// says what the opponent wins: where the game stops, in its review, and among the player's mistakes.

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const after = (time: number) => vi.advanceTimersByTimeAsync(time);

const engine = engineThatSearches(engineFor(twoReplies, lineOf(twoReplies)).engine.search);

/** What there is to see and to read once the opponent has replied. */
const seen = (line: Line, marks: Mark[], reason?: Reason | string) => ({
  reply: makeUci(line.lastMove!),
  marks: drawn(marks),
  says: typeof reason === 'object' ? sentence(reason, de) : reason,
});

const expected = {
  reply: 'f2e3',
  marks: ['red c2g2', 'red e3g5', 'circle g5'],
  says: 'Abzug: Der gegnerische Turm gibt Schach, so fällt dein Läufer.',
};

/** Somebody at this game, and what they see where it has stopped. */
function sitDown(game: Game) {
  let halting: Halting | undefined;
  const playing = new Playing(game, engine, ({ halt }) => (halting = halt));
  playing.start();
  return { playing, atTheHalt: () => seen(halting!.line, halting!.marks, halting!.says) };
}

/** The player makes the blunder. If the game stops there, the board shows the reply by now. */
async function blunder({ halts }: { halts: boolean }) {
  const { fen, last, move: wrong } = twoReplies;
  const player = sitDown(play(begin('white', { start: fen, strength: 1800, halts }), last));
  player.playing.play(move(wrong));
  if (halts) await after(2200);
  return player;
}

/** What the review of this game shows at its blunder, and the game with what the review has added. */
async function inReview(game: Game) {
  let found: OwnBlunder | undefined;
  const reviewing = new Reviewing(
    game,
    engine,
    ({ blunders }) => (found = blunders[0]),
    (entries) => (game = entries.reduce((before, entry) => before.note(entry), game)),
    async () => {},
  );
  reviewing.start();
  await after(1000);
  reviewing.leave();
  const halting = Halting.at(found!).decide(found!.why!).proceed().proceed();
  return { game, shows: seen(halting.line, halting.marks, halting.says) };
}

/** What "Your mistakes" shows after the same blunder. */
async function amongMistakes(game: Game) {
  const [past] = pastBlundersIn(kept('a game', game.entries));
  const listeners = { onchange: () => {}, onresult: () => {} };
  const player = new Solving(Attempt.atBlunder(past!), askInstead(past!, engine), listeners);
  player.start();
  while (player.attempt.phase !== 'player') await vi.advanceTimersToNextTimerAsync();
  player.play(past!.line.lastMove!);
  while (!player.attempt.why) await vi.advanceTimersToNextTimerAsync();
  const { line, marks, why } = player.attempt;
  player.end();
  return seen(line, marks, why!.reason);
}

test('where the game stops, the arrows go with the reply, also when the player comes back', async () => {
  const { playing, atTheHalt } = await blunder({ halts: true });
  expect(atTheHalt()).toEqual(expected);
  playing.leave();
  const { entries } = playing.game;
  const halt = entries.find((entry) => entry.kind === 'halt');
  expect(drawn(halt!.lost!.marks), 'they are kept like that').toEqual(expected.marks);
  const again = sitDown(Game.of(kept('a game', entries)));
  await after(2200);
  expect(again.atTheHalt()).toEqual(expected);
  again.playing.leave();
});

describe.each([
  { when: 'if the game has stopped there', halts: true },
  { when: 'if it has not', halts: false },
])('$when', ({ halts }) => {
  async function over() {
    const { playing } = await blunder({ halts });
    if (halts) playing.stay();
    playing.resign();
    playing.leave();
    expect(playing.game.own.map(({ halt }) => !!halt?.lost)).toEqual([halts]);
    return playing.game;
  }

  test('the arrows go with the reply in the review as well', async () => {
    expect((await inReview(await over())).shows).toEqual(expected);
  });

  test('the arrows go with the reply among the mistakes as well', async () => {
    const { game } = await inReview(await over());
    expect(await amongMistakes(game)).toEqual(expected);
  });
});
