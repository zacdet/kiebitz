/** Keeps what the engine has found about moves that were drawn, so that nobody asks it twice. */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import type { Question } from '../src/blunder/examine';
import { Line } from '../src/board/line';
import { ENGINE_VERSION, type Engine, type Finding } from '../src/engine/engine';
import type { Evaluation } from '../src/game/entry';
import { evaluationsOf, knownIn } from '../src/game/evaluation';

/** A move that was drawn. Whatever else there is to say about it goes into the file as well. */
interface Drawn {
  id: string;
}

/** A line of the file: what the engine has found about a move while a script was running. */
interface Row extends Drawn {
  /** Another version of the engine may find something else, so there it counts for nothing. */
  engine: string;
  evaluations: Evaluation[];
}

/**
 * The evaluations in a file. Whatever is new goes to its end at once, and what is there never
 * changes. So whoever stops in the middle goes on from there with the same file. Without a file,
 * nothing is known and nothing is kept.
 */
export class KnownEvaluations {
  /** About how many moves the engine had to be asked so far. */
  asked = 0;
  private readonly known: Map<string, Row[]>;

  constructor(private readonly file?: string) {
    const lines = file && existsSync(file) ? readFileSync(file, 'utf8').split('\n') : [];
    const rows = lines.filter(Boolean).map((line) => JSON.parse(line) as Row);
    this.known = Map.groupBy(
      rows.filter(({ engine }) => engine === ENGINE_VERSION),
      ({ id }) => id,
    );
  }

  /** Does something that needs the engine, and only asks it what is not in the file. */
  async with<T extends Drawn, Result>(
    drawn: T,
    engine: Engine,
    run: (engine: Engine) => Promise<Result>,
  ): Promise<Result> {
    const known = knownIn((this.known.get(drawn.id) ?? []).flatMap((row) => row.evaluations));
    const found: (Question & { finding: Finding })[] = [];
    const result = await run({
      search: async (position, nodes, signal) => {
        const ask = Line.from(position);
        const before = known(ask, nodes);
        if (before) return before;
        const finding = await engine.search(position, nodes, signal);
        if (finding) found.push({ ask, nodes, finding });
        return finding;
      },
    });
    if (!found.length) return result;
    this.asked++;
    const row: Row = { ...drawn, engine: ENGINE_VERSION, evaluations: evaluationsOf(found) };
    if (this.file) appendFileSync(this.file, `${JSON.stringify(row)}\n`);
    return result;
  }
}
