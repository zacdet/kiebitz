import 'fake-indexeddb/auto';
import { makeFen } from 'chessops/fen';
import { expect, test } from 'vitest';
import file from '../../docs/example-games.json?raw';
import { check } from '../blunder/check';
import type { Line } from '../board/line';
import { ENGINE_VERSION, type Engine } from '../engine/engine';
import de from '../i18n/de/why';
import { BrowserStorage } from '../progress/browser-storage';
import { toFile } from '../progress/file';
import { Progress } from '../progress/progress';
import { readFinding } from '../why/cases.test-support';
import { askInGame } from '../why/game';
import { sentence } from '../why/sentence';
import { exampleGames } from './example-games.test-support';
import { begin, kept, play } from './game.test-support';
import { keptGame } from './kept';

// `file` is for everybody who wants to see in the app what it says about blunders in real games.

/** They are old enough that whatever is wrong in them is due among “Your mistakes” at once. */
const from = Date.UTC(2026, 10, 1);
const HOUR = 60 * 60 * 1000;

const fenOf = ({ position }: Line) => makeFen(position.toSetup());

test('the file has nothing but the moves of these games and their end', async () => {
  const entries = exampleGames.flatMap(({ id, moves, player, strength }, i) => {
    // Nobody has measured how strong this version of the opponents is, so the game says nothing
    // about how strong the player is.
    const opponent = { number: 1, version: 0 };
    const beginning = begin(player, { engine: ENGINE_VERSION, lot: id, opponent, strength });
    const game = play(beginning, moves).resign();
    return kept(id, game.entries, from + i * HOUR).map((entry) => {
      const device = 'lichess.org';
      return entry.kind === 'beginning'
        ? { ...entry, after: undefined, device }
        : { ...entry, device };
    });
  });
  // After a change, `pnpm test example-games -u` writes it.
  await expect(toFile([], entries)).toMatchFileSnapshot('../../docs/example-games.json');
});

test.each(exampleGames)('$id can be read in, and then the app says: $says', async (example) => {
  const { id, looks, moves, ply, says, unmoved } = example;
  const progress = new Progress(new BrowserStorage(id), {
    choose: async () => new Blob([file]),
    save: async () => {},
  });
  expect(await progress.readIn()).toEqual({ results: 0, games: exampleGames.length });
  const { beginning, end, entries, line, own } = (await keptGame(progress.games, id))!;
  expect(end, 'only a game that is over has a review').toBeDefined();
  // At Lichess, a king that castles takes its rook, but the app tells the engine something else.
  expect(entries.flatMap((entry) => (entry.kind === 'move' ? entry.move : [])).join(' ')).toBe(
    moves,
  );
  expect(own.every(({ halt }) => !halt)).toBe(true);

  const blunder = line.at(ply);
  const [first] = looks.map(({ before, after }) => ({
    before: readFinding(before),
    after: readFinding(after),
  }));
  expect(check(blunder, first!, beginning.strength)).toMatchObject({ isBlunder: true });
  const engine: Engine = {
    search: async (position, nodes) => {
      const { before, after } = looks[nodes / 1e6 - 1]!;
      const isAt = (line: Line) => fenOf(line) === makeFen(position.toSetup());
      if (isAt(blunder)) return readFinding(after);
      return isAt(blunder.back()) ? readFinding(before) : unmoved && readFinding(unmoved);
    },
  };
  const { lost, missed } = (await askInGame(blunder, engine))!;
  expect(sentence((lost ?? missed)!, de)).toBe(says);
});
