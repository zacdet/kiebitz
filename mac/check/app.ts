import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer, type AddressInfo, type Server } from 'node:net';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { test as base, expect } from '@playwright/test';
import { middleOf, piecesOnBoard, type Box } from '../../e2e/support/board';
import { ownPuzzles, positionsOf, promotions } from '../../e2e/support/own-puzzles';

export { expect };

/** Where `setup.ts` has put the two apps, and where the Macs of the tests have their homes. */
export const folder = process.env.FREIBAUER_CHECK!;

/** The app as `pnpm mac:install` installs it. Nobody starts it here, because it would be seen. */
export const shipped = join(folder, 'Freibauer.app');

/** The same app, but out of sight and remote-controlled. See main.swift. */
export const checked = join(folder, 'Checked.app');

/** Every test gets a Mac on which nobody has used the app so far. */
export const test = base.extend<{ mac: Mac }>({
  mac: async ({}, use, info) => {
    const mac = await Mac.setUp();
    await use(mac);
    if (info.status !== info.expectedStatus) await mac.photograph(info.outputPath('window.png'));
    await mac.tearDown();
    // Whatever a test is about, the app never asks for anything outside, and nothing goes wrong
    // without anybody noticing.
    expect(mac.requests, 'requests to the outside').toEqual([]);
    expect(mac.errors, 'errors in the page').toEqual([]);
  },
});

/** A Mac as far as the app can tell: a home for one user, and a line to the outside. */
export class Mac {
  readonly home = mkdtempSync(join(folder, 'home-'));
  readonly dataFolder = join(this.home, 'Library/Application Support/Freibauer');
  /** What has tried to get out. */
  readonly requests: string[] = [];
  readonly errors: string[] = [];
  private readonly apps: App[] = [];

  private constructor(private readonly outside: Server) {
    outside.on('connection', (socket) => {
      socket.once('data', (data) => {
        this.requests.push(data.toString().split('\r\n')[0]!);
        socket.destroy();
      });
    });
  }

  static async setUp(): Promise<Mac> {
    const outside = createServer();
    await new Promise<void>((ready) => outside.listen(0, '127.0.0.1', ready));
    return new Mac(outside);
  }

  /**
   * Starts the app and waits for its window. It speaks English unless told otherwise. With a limit,
   * the disk is full as soon as somebody writes more kilobytes at once.
   */
  async start({ language = 'en', limit }: { language?: string; limit?: number } = {}) {
    const app = new App(this, this.launch(language, limit));
    this.apps.push(app);
    await app.started;
    return app;
  }

  async photograph(file: string): Promise<void> {
    await this.apps.findLast((app) => app.isOpen)?.photograph(file);
  }

  async tearDown(): Promise<void> {
    await Promise.all(this.apps.map((app) => app.crash()));
    this.outside.close();
  }

  private launch(language: string, limit?: number): ChildProcess {
    const { port } = this.outside.address() as AddressInfo;
    const program = join(checked, 'Contents/MacOS/Freibauer');
    // The system cuts off what is longer. It would end the app as well, but for the trap.
    const full = limit === undefined ? '' : `trap '' XFSZ; ulimit -f ${limit}; `;
    const script = `${full}exec "$0" "$@"`;
    return spawn('sh', ['-c', script, program, `${port}`, '-AppleLanguages', `(${language})`], {
      env: { ...process.env, CFFIXED_USER_HOME: this.home },
      stdio: ['pipe', 'pipe', 'inherit'],
    });
  }
}

/** The app while it runs, as the player meets it. */
export class App {
  readonly started: Promise<void>;
  /** The links it has opened in the browser. */
  readonly links: string[] = [];
  readonly dialogs: string[] = [];
  /** What the page says about itself, see pages/progress.ts. */
  readonly kept: number[] = [];
  private readonly exit: Promise<number | null>;
  private readonly answers = new Map<number, (answer: Answer) => void>();
  private asked = 0;

  constructor(
    mac: Mac,
    private readonly program: ChildProcess,
  ) {
    this.exit = new Promise((resolve) => program.once('exit', resolve));
    this.started = new Promise((resolve, reject) => {
      void this.exit.then((code) => reject(new Error(`The app has ended with ${code}`)));
      createInterface({ input: program.stdout! }).on('line', (line) => {
        const report = JSON.parse(line);
        if ('id' in report) this.answers.get(report.id)!(report);
        if ('started' in report) resolve();
        if ('request' in report) mac.requests.push(report.request);
        if ('error' in report) mac.errors.push(report.error);
        if ('link' in report) this.links.push(report.link);
        if ('dialog' in report) this.dialogs.push(report.dialog);
        if ('kept' in report) this.kept.push(report.kept);
      });
    });
  }

  get pid(): number {
    return this.program.pid!;
  }

  get isOpen(): boolean {
    return this.program.exitCode === null && this.program.signalCode === null;
  }

  /** Runs a function in the page. It can only use what it is given. */
  async evaluate<T, A extends unknown[]>(work: Work<T, A>, ...args: A): Promise<T> {
    const values = JSON.stringify(args);
    const script = `return JSON.stringify((await (${work})(...${values})) ?? null)`;
    return JSON.parse((await this.ask({ do: 'evaluate', script })) as string);
  }

  /** The same, but the rules for what the page may load do not apply. */
  async evaluateApart<T, A extends unknown[]>(work: Work<T, A>, ...args: A): Promise<T> {
    const values = JSON.stringify(args);
    const script = `return JSON.stringify((await (${work})(...${values})) ?? null)`;
    return JSON.parse((await this.ask({ do: 'evaluate', script, apart: true })) as string);
  }

  /** Opens another page of the app. */
  async open(path: string): Promise<void> {
    await this.evaluate((path) => void (location.href = path), path);
    await expect.poll(() => this.evaluate(() => location.pathname)).toBe(`/${path}`);
  }

  async clickAt({ x, y }: { x: number; y: number }): Promise<void> {
    await this.ask({ do: 'click', x, y });
  }

  /** Clicks the link or the button with this in its name, as soon as it is there. */
  async click(name: string): Promise<void> {
    const find = () =>
      this.evaluate((name) => {
        const all = [...document.querySelectorAll('a, button')];
        const element = all.find((element) =>
          (element.getAttribute('aria-label') ?? element.textContent).includes(name),
        );
        element?.scrollIntoView({ block: 'nearest' });
        const box = element?.getBoundingClientRect();
        return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }, name);
    await expect.poll(find, `a link or button with “${name}”`).toBeTruthy();
    await this.clickAt((await find())!);
  }

  /** Solves the puzzle on the board, whichever it is. */
  async solvePuzzle(): Promise<void> {
    await this.shows('Find the best move for ');
    const text = await this.text();
    const bottom = text.includes('Find the best move for White') ? 'white' : 'black';
    const look = () => this.evaluate(piecesOnBoard, bottom === 'black');
    const click = async (square: string) => {
      const box = await this.evaluate(
        () => document.querySelector('cg-board')!.getBoundingClientRect().toJSON() as Box,
      );
      await this.clickAt(middleOf(square, box, bottom));
    };

    const find = async () => ownPuzzles.get(await look());
    await expect.poll(find, { intervals: [50] }).toBeDefined();
    const puzzle = (await find())!;
    const positions = positionsOf(puzzle);
    // The first move is the opponent's, and then both sides move in turn.
    for (const [i, move] of puzzle.moves.split(' ').entries()) {
      if (i % 2 === 1) {
        await click(move.slice(0, 2));
        await click(move.slice(2, 4));
        const piece = promotions[move[4] ?? ''];
        if (piece) await this.click(piece);
      }
      await expect.poll(look, { intervals: [50] }).toBe(positions[i]);
    }
    await this.shows('Solved');
  }

  /** Waits until the page shows this text. */
  async shows(text: string): Promise<void> {
    await expect.poll(() => this.text()).toContain(text);
  }

  /** What the player picks in the next dialog. */
  async pickNext(file: string): Promise<void> {
    await this.ask({ do: 'pick', file });
  }

  /** What there is to see of the app outside of its page. */
  look(): Promise<Look> {
    return this.ask({ do: 'look' }) as Promise<Look>;
  }

  /** Gives the window another place and another size. */
  async move(frame: string): Promise<void> {
    await this.ask({ do: 'move', frame });
  }

  async photograph(file: string): Promise<void> {
    await this.ask({ do: 'photograph', file });
  }

  /** Quits the app with its menu or by closing its window, and waits until it is gone. */
  async quit(how: 'quit' | 'close' = 'quit'): Promise<void> {
    void this.ask({ do: how });
    expect(await this.exit).toBe(0);
  }

  /** Ends the app from one moment to the next. */
  async crash(): Promise<void> {
    this.program.kill('SIGKILL');
    await this.exit;
  }

  /** Ends only the page. The app stays. */
  crashPage(): void {
    process.kill(this.processes().WebContent, 'SIGKILL');
  }

  /** The app and the processes WebKit has started for it, by what they do. */
  processes(): Record<'App' | 'GPU' | 'Networking' | 'WebContent', number> {
    const services = execFileSync('launchctl', ['print', `pid/${this.pid}`], { encoding: 'utf8' });
    const find = (kind: string) => {
      // Others are listed as well, without a process.
      const line = new RegExp(`^\\s+([1-9]\\d*) .*com\\.apple\\.WebKit\\.${kind}`, 'm');
      const [, pid] = services.match(line)!;
      return Number(pid);
    };
    const [GPU, Networking, WebContent] = ['GPU', 'Networking', 'WebContent'].map(find);
    return { App: this.pid, GPU: GPU!, Networking: Networking!, WebContent: WebContent! };
  }

  private text(): Promise<string> {
    return this.evaluate(() => document.body.innerText);
  }

  private async ask(command: object): Promise<unknown> {
    const id = ++this.asked;
    const answered = new Promise<Answer>((resolve) => this.answers.set(id, resolve));
    this.program.stdin!.write(`${JSON.stringify({ id, ...command })}\n`);
    const answer = await answered;
    this.answers.delete(id);
    if (answer.failed) throw new Error(answer.failed);
    return answer.value;
  }
}

type Work<T, A extends unknown[]> = (...args: A) => T | Promise<T>;

type Answer = { value?: unknown; failed?: string };

interface Look {
  active: boolean;
  alpha: number;
  frame: string;
  /** All entries of the menu, and the key if it goes with ⌘. */
  menu: string[];
  /** Those among them that do nothing. */
  dead: string[];
}
