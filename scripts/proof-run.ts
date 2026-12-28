/**
 * Runs tests for `pnpm proof`, with other code than there is in the files. The files stay as they
 * are. It is a process of its own, because nothing else can be stopped if its code never ends.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startVitest, type TestModuleState } from 'vitest/node';
import type { TestFile } from './trials.ts';

export interface Order {
  /** The other code, by the paths of the files. */
  code: Record<string, string>;
  /** The test files. One failure is enough to end them. Without them, all run that load the code. */
  tests?: string[];
}

/** What there is to say about a test file once it has run. */
export interface Ran extends TestFile {
  state: TestModuleState;
  /** The checkpoints that its tests have come to. */
  reached: number[];
  /** The first test in it that has failed. */
  failed?: string;
  /** Whether this test has only taken too long. */
  isLate: boolean;
}

/**
 * It says when it has loaded some of the other code, and when it is through with a test file. In the
 * end, it says how the tests went.
 */
export type Message = { loaded: string } | { ended: string } | Result;

export interface Result {
  ran: Ran[];
  /** Whether the code has caused an error that belongs to no test. */
  hasError: boolean;
  /** Why nothing can be said about the tests, although they have run. */
  trouble?: string;
}

const send = (message: Message) => new Promise((sent) => process.send!(message, sent));

// What the tests need for a while is in a folder of its own, so that nothing of it can stay behind.
const temp = mkdtempSync(join(tmpdir(), 'freibauer-'));
process.env.TMPDIR = temp;
process.once('exit', () => rmSync(temp, { recursive: true, force: true }));

// If whoever has started it is gone, nobody needs it any more. Vitest then ends its own processes.
process.once('disconnect', () => process.exit());

process.once('message', async ({ code, tests }: Order) => {
  const { state } = await startVitest(
    tests,
    {
      watch: false,
      // Nothing may be saved. Later runs would take it for the code in the files.
      cache: false,
      fsModuleCache: false,
      update: 'none',
      reporters: [{ onTestModuleEnd: ({ moduleId }) => void send({ ended: moduleId }) }],
      silent: true,
      // A busy computer is no fault. Whoever has sent the order knows when to stop.
      testTimeout: 0,
      hookTimeout: 0,
      // With a fault, a list may grow without end. The tests need a quarter of these megabytes.
      execArgv: ['--max-old-space-size=1000'],
      ...(tests ? { bail: 1, maxWorkers: 1 } : { related: Object.keys(code) }),
    },
    {
      plugins: [
        {
          name: 'proof',
          enforce: 'pre',
          config: () => ({ test: { setupFiles: [`${import.meta.dirname}/proof-checkpoints.ts`] } }),
          transform(_, id) {
            if (id in code) void send({ loaded: id });
            return code[id];
          },
        },
      ],
    },
  );
  const ran = state.getTestModules().map((module) => {
    const { setupDuration, collectDuration, duration } = module.diagnostic();
    const [failed] = module.children.allTests('failed');
    return {
      name: module.relativeModuleId,
      state: module.state(),
      seconds: (setupDuration + collectDuration + duration) / 1000,
      reached: module.meta().reached ?? [],
      failed: failed?.fullName,
      isLate: !!failed?.result().errors?.some(({ message }) => message.includes('timed out in')),
    };
  });
  const errors = state.getUnhandledErrors() as { type: string; message: string }[];
  // This is what Vitest calls it when one of its processes is gone.
  const broken = errors.find(({ type }) => type === 'Unhandled Error');
  await send({ ran, hasError: errors.length > 0, trouble: broken?.message });
  process.exit();
});
