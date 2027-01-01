import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer, type AddressInfo, type Server } from 'node:net';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as wait } from 'node:timers/promises';
import { test as base, expect } from '@playwright/test';
import type { Color } from 'chessops/types';
import { preview } from 'vite';
import { middleOf, piecesOnBoard, type Box } from '../../e2e/support/board';
import { byteOf, drawWithNextClick } from '../../e2e/support/game';
import {
  ownPuzzles,
  playSolution,
  playWrongMove,
  type Player,
} from '../../e2e/support/own-puzzles';
import type { Case } from '../../src/game/cases.test-support';
import texts from '../../src/i18n/en/aftermath';
import exercise from '../../src/i18n/en/exercise';
import frame from '../../src/i18n/en/frame';
import game from '../../src/i18n/en/game';
import halt from '../../src/i18n/en/halt';
import practice from '../../src/i18n/en/practice';
import profile from '../../src/i18n/en/profile';
import type { Tab } from '../../src/page';

export { expect };

/** Where `setup.ts` has put the two apps, and where the Macs of the tests have their homes. */
export const folder = process.env.FREIBAUER_CHECK!;

/** The app as `pnpm mac:install` installs it. Nobody starts it here, because it would be seen. */
export const shipped = join(folder, 'Freibauer.app');

/** The same app, but out of sight and remote-controlled. See main.swift. */
export const checked = join(folder, 'Checked.app');

/**
 * Every test gets a Mac on which nobody has used the app so far, and the address of the website if
 * it asks for it.
 */
export const test = base.extend<{ mac: Mac; website: string }>({
  mac: async ({}, use, testInfo) => {
    const mac = await Mac.setUp();
    await use(mac);
    if (testInfo.status !== testInfo.expectedStatus) {
      // An app that hangs cannot be photographed.
      await Promise.race([mac.photograph(testInfo.outputPath('window.png')), wait(5_000)]);
    }
    await mac.tearDown();
    // Whatever a test is about, the app never asks for anything outside, and nothing goes wrong
    // without anybody noticing.
    expect(mac.requests, 'requests to the outside').toEqual([]);
    expect(mac.errors, 'errors in the page').toEqual([]);
  },
  website: async ({}, use) => {
    // The files of the app are those of the website.
    const server = await preview({
      build: { outDir: join(shipped, 'Contents/Resources/web') },
      preview: { host: '127.0.0.1', port: 0 },
    });
    await use(server.resolvedUrls!.local[0]!);
    await server.close();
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
   * Starts the app and waits for its window. The Mac speaks English unless told otherwise. With a
   * limit, the disk is full as soon as somebody writes more kilobytes at once.
   */
  async start({ language = 'en', limit, onDoubleClick, crashAtOnce = false }: Circumstances = {}) {
    const app = new App(this, this.launch(language, limit, onDoubleClick));
    this.apps.push(app);
    if (crashAtOnce) {
      const crash = () => process.kill(app.process('WebContent'), 'SIGKILL');
      await expect(crash).toPass({ intervals: [1] });
    }
    await app.started;
    return app;
  }

  /** Starts the app and goes to the start page. New players first meet the test. */
  async openStartPage(): Promise<App> {
    const app = await this.start();
    await app.goTo('start');
    return app;
  }

  async photograph(file: string): Promise<void> {
    await this.apps.findLast((app) => app.isOpen)?.photograph(file);
  }

  async tearDown(): Promise<void> {
    await Promise.all(this.apps.map((app) => app.crash()));
    this.outside.close();
  }

  private launch(language: string, limit?: number, onDoubleClick?: string): ChildProcess {
    const { port } = this.outside.address() as AddressInfo;
    const program = join(checked, 'Contents/MacOS/Freibauer');
    // The system cuts off what is longer. It would end the app as well, but for the trap.
    const full = limit === undefined ? '' : `trap '' XFSZ; ulimit -f ${limit}; `;
    const script = `${full}exec "$0" "$@"`;
    const settings = ['-AppleLanguages', `(${language})`];
    if (onDoubleClick) settings.push('-AppleActionOnDoubleClick', onDoubleClick);
    return spawn('sh', ['-c', script, program, `${port}`, ...settings], {
      env: { ...process.env, CFFIXED_USER_HOME: this.home },
      stdio: ['pipe', 'pipe', 'inherit'],
    });
  }
}

interface Circumstances {
  language?: string;
  limit?: number;
  /** What the settings of the system say about a double click on a title bar. */
  onDoubleClick?: string;
  /** The page crashes before it is there. */
  crashAtOnce?: boolean;
}

/** The app while it runs, as the player meets it. */
export class App {
  readonly started: Promise<void>;
  /** The links it has opened in the browser. */
  readonly links: string[] = [];
  readonly dialogs: string[] = [];
  /** What a click on its title bar has made the window do. */
  readonly moves: string[] = [];
  /** What the page says it has kept, see crash.spec.ts. */
  readonly kept: number[] = [];
  private readonly exit: Promise<number | null>;
  private readonly answers = new Map<number, (answer: Answer) => void>();
  private asked = 0;
  /** Called when the window has loaded a page. */
  private loaded = () => {};

  constructor(
    mac: Mac,
    private readonly program: ChildProcess,
  ) {
    this.exit = new Promise((resolve) => program.once('exit', resolve));
    createInterface({ input: program.stdout! }).on('line', (line) => {
      const report = JSON.parse(line);
      if ('id' in report) this.answers.get(report.id)!(report);
      if ('loaded' in report) this.loaded();
      if ('request' in report) mac.requests.push(report.request);
      if ('error' in report) mac.errors.push(report.error);
      if ('link' in report) this.links.push(report.link);
      if ('window' in report) this.moves.push(report.window);
      if ('dialog' in report) this.dialogs.push(report.dialog);
      if ('kept' in report) this.kept.push(report.kept);
    });
    this.started = this.nextPage();
  }

  get isOpen(): boolean {
    return this.program.exitCode === null && this.program.signalCode === null;
  }

  /** Runs a function in the page. It can only use what it is given. */
  evaluate<T, V extends unknown[]>(work: Work<T, V>, ...values: V): Promise<T> {
    return this.run(work, values, false);
  }

  /** The same, but the rules for what the page may load do not apply. */
  evaluateApart<T, V extends unknown[]>(work: Work<T, V>, ...values: V): Promise<T> {
    return this.run(work, values, true);
  }

  /** Opens another file of the app in its window. */
  async open(path: string): Promise<void> {
    const opened = this.nextPage();
    await this.ask({ do: 'open', path });
    await opened;
  }

  async clickAt({ x, y }: { x: number; y: number }): Promise<void> {
    await this.ask({ do: 'click', x, y });
  }

  /**
   * Clicks a link, a button or the words next to a box to tick, as soon as they are on the page. What
   * is in the bar does not count, because some of that is called like something on a page.
   */
  async click(name: string): Promise<void> {
    await this.clickIn('main', name);
  }

  /** Goes to the first page of a tab. They are there on every page. */
  async goTo(tab: Tab): Promise<void> {
    await this.clickIn('nav', frame[tab]);
  }

  /** Clicks the arrow, which leads back to the page with this name. */
  async goBackTo(page: string): Promise<void> {
    await this.clickIn('header', frame.backTo.replace('{page}', page));
  }

  /** Goes to the profile and chooses the language with this name. */
  async speak(language: string): Promise<void> {
    await this.toProfile();
    await this.click(language);
  }

  /** Clicks whatever has this in its name, in one part of the window. */
  private async clickIn(part: 'header' | 'main' | 'nav', name: string): Promise<void> {
    const find = () =>
      this.evaluate(
        (part, name) => {
          const all = [...document.querySelector(part)!.querySelectorAll('a, button, label')];
          const element = all.find((element) =>
            (element.getAttribute('aria-label') ?? element.textContent).includes(name),
          );
          const before = element?.getBoundingClientRect().y;
          element?.scrollIntoView({ block: 'nearest' });
          const box = element?.getBoundingClientRect();
          // Right after a page has begun, WebKit may take back how far it has scrolled. So look again.
          if (!box || box.y !== before) return undefined;
          return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        },
        part,
        name,
      );
    let place: Awaited<ReturnType<typeof find>>;
    await expect
      .poll(async () => (place = await find()), {
        ...often,
        message: `a link or button with “${name}”`,
      })
      .toBeTruthy();
    await this.clickAt(place!);
  }

  /** Goes to the profile, as the player does. The numbers are there. */
  async toProfile(): Promise<void> {
    await this.goTo('profile');
  }

  /** The same, and on to the page that saves progress and reads it in. */
  async toProgress(): Promise<void> {
    await this.toProfile();
    await this.click(profile.keep);
  }

  /** The same, and on to the page that says what comes from whom. */
  async toSources(): Promise<void> {
    await this.toProfile();
    await this.click(profile.sources);
  }

  /** Goes to the single puzzles, as the player does. */
  async toPuzzles(): Promise<void> {
    await this.goTo('practise');
    await this.click(practice.solve);
  }

  /** Solves the puzzle on the board, whichever it is. */
  async solvePuzzle(): Promise<void> {
    const { puzzle, player } = await this.puzzleOnBoard();
    await playSolution(puzzle, player);
    // The word “Solved” is only there for a second.
    const solved = () => this.evaluate(() => !!document.querySelector('[role=status].right'));
    await expect.poll(solved, often).toBe(true);
  }

  /**
   * Gets the puzzle on the board wrong, whichever it is, and has the solution shown as soon as the
   * board is back. Says whether it has shown the opponent's reply before that, which only the chess
   * engine knows.
   */
  async missPuzzle(): Promise<boolean> {
    const replied = await this.failPuzzle();
    await this.showSolution();
    return replied;
  }

  /** The same, up to where the board is back. */
  async failPuzzle(): Promise<boolean> {
    const { puzzle, player } = await this.puzzleOnBoard();
    await playWrongMove(puzzle, player);
    let replied = false;
    const isBack = async () => {
      const text = await this.text();
      replied ||= text.includes(texts.reply);
      return text.includes(exercise.findBetter);
    };
    await expect.poll(isBack, often).toBe(true);
    return replied;
  }

  /** The player has searched long enough. */
  async showSolution(): Promise<void> {
    await this.click(exercise.reveal);
    await this.showsSolution();
  }

  /** Waits until the solution of the puzzle is there. */
  async showsSolution(): Promise<void> {
    // On strategy, the app only names the theme.
    const isThere = async () => /^(Solution|Theme): /m.test(await this.text());
    await expect.poll(isThere, often).toBe(true);
  }

  /**
   * Begins a game that stops at blunders, against the opponent of this one, who plays the same as
   * long as the player does. Returns whoever plays it.
   */
  async beginGame({ lot, opponent, player }: Case): Promise<Player> {
    // What the start page does with all games so far takes memory as well.
    await this.goTo('start');
    await expect
      .poll(() => this.evaluate(() => !!document.querySelector('#why')), often)
      .toBe(true);
    await this.goTo('play');
    await this.click(`${game.opponent} ${opponent}`);
    await this.click(game[player]);
    await this.evaluate(drawWithNextClick, byteOf(lot));
    await this.click(halt.halting);
    // Before that, the board does not take any moves.
    await this.shows(game.resign);
    return this.playerOf(player);
  }

  private async puzzleOnBoard() {
    await this.shows('Find the best move for ');
    const text = await this.text();
    const bottom = text.includes('Find the best move for White') ? 'white' : 'black';
    const find = async () => ownPuzzles[bottom].get(await this.pieces(bottom));
    await expect.poll(find, often).toBeDefined();
    return { puzzle: (await find())!, player: this.playerOf(bottom) };
  }

  /** Whoever plays from this side of the board. */
  playerOf(bottom: Color): Player {
    const click = async (square: string) => {
      const box = await this.evaluate(
        () => document.querySelector('cg-board')!.getBoundingClientRect().toJSON() as Box,
      );
      await this.clickAt(middleOf(square, box, bottom));
    };
    return {
      sees: (position) => expect.poll(() => this.pieces(bottom), often).toBe(position),
      move: async (from, to, piece) => {
        await click(from);
        await click(to);
        if (piece) await this.click(piece);
      },
    };
  }

  /** The position on the board, seen from this side of it. */
  pieces(bottom: Color): Promise<string> {
    return this.evaluate(piecesOnBoard, bottom === 'black');
  }

  /** Waits until the page shows this text. */
  async shows(text: string): Promise<void> {
    await expect.poll(() => this.text(), often).toContain(text);
  }

  /** Whether the page shows this text now. */
  async has(text: string): Promise<boolean> {
    return (await this.text()).includes(text);
  }

  /** What the player picks in the next dialog. */
  async pickNext(file: string): Promise<void> {
    await this.ask({ do: 'pick', file });
  }

  /** Pastes a picture with the menu, as after a screenshot that the system has copied. */
  async paste(file: string): Promise<void> {
    await this.ask({ do: 'paste', file });
  }

  /** Drags a file from another app into the window, and says whether the page has taken it. */
  drop(file: string): Promise<boolean> {
    return this.ask({ do: 'drop', file }) as Promise<boolean>;
  }

  /** From now on, the player leaves every dialog open. */
  async hesitate(): Promise<void> {
    await this.ask({ do: 'hesitate' });
  }

  /** What there is to see of the app outside of its page. */
  look(): Promise<Look> {
    return this.ask({ do: 'look' }) as Promise<Look>;
  }

  /** Chooses this in the menu. Fails if it is grey. */
  async choose(entry: string): Promise<void> {
    await this.ask({ do: 'choose', entry });
  }

  /** Waits until exactly these of the entries that belong to the page can be chosen. */
  async isReadyFor(...entries: string[]): Promise<void> {
    const own = async () => (await this.look()).ready;
    const inOrder = ownEntries.filter((entry) => entries.includes(entry));
    expect(inOrder, 'the names of the entries').toHaveLength(entries.length);
    await expect.poll(own, often).toEqual(inOrder);
  }

  /** What gets a click at these places of the page, by what AppKit says: mostly the page itself. */
  whoGets(places: { x: number; y: number }[]): Promise<string[]> {
    return this.ask({ do: 'find', places: places.map(({ x, y }) => [x, y]) }) as Promise<string[]>;
  }

  /** Where the three buttons of the window are on the page: x, y, width and height. */
  windowButtons(): Promise<number[][]> {
    return this.ask({ do: 'buttons' }) as Promise<number[][]>;
  }

  /** Presses the mouse there, on whatever gets it by what AppKit says. */
  async press({ x, y }: { x: number; y: number }, count = 1): Promise<void> {
    await this.ask({ do: 'press', x, y, count });
  }

  /** What changes when the window goes to full screen or back, or fails to. Nobody sees it. */
  async fillScreen(filled: boolean, fails = false): Promise<void> {
    await this.ask({ do: 'fill the screen', filled, fails });
  }

  /** Presses a key together with ⌘. */
  async pressKey(key: string): Promise<void> {
    await this.ask({ do: 'press key', key });
  }

  /** Gives the window another place and another size. */
  async move(frame: string): Promise<void> {
    await this.ask({ do: 'move', frame });
  }

  /**
   * Another window lies in front of it from now on, or does not any more. After about half a
   * minute, the system slows down the timers of a page that nobody sees. This waits until it does,
   * because the engine is as fast as in front before that.
   */
  async cover(covered: boolean): Promise<void> {
    await this.ask({ do: 'cover', covered });
    // On a busy Mac, they may seem slow long before that.
    if (covered) await wait(45_000);
    const isSlow = () =>
      this.evaluate(async () => {
        const begin = performance.now();
        for (let i = 0; i < 5; i++) await new Promise((next) => setTimeout(next, 50));
        // It should be 250.
        return performance.now() - begin > 450;
      });
    const message = 'the timers of the page are slowed down';
    await expect.poll(isSlow, { message, timeout: 90_000 }).toBe(covered);
  }

  /** From now on, the page takes its window for the one that the player works in. */
  async focus(): Promise<void> {
    await this.ask({ do: 'focus' });
    await expect.poll(() => this.evaluate(() => document.hasFocus()), often).toBe(true);
  }

  async photograph(file: string): Promise<void> {
    await this.ask({ do: 'photograph', file });
  }

  /** Chooses “quit” in the menu. If something is not written yet, the app asks first. */
  async tryToQuit(): Promise<void> {
    await this.ask({ do: 'quit' });
  }

  /** Quits the app with its menu, its key or by closing its window, and waits until it is gone. */
  async quit(how: 'quit' | '⌘Q' | 'close' = 'quit'): Promise<void> {
    void this.ask(how === '⌘Q' ? { do: 'press key', key: 'q' } : { do: how });
    expect(await this.exit).toBe(0);
  }

  /** The same, and if the app asks, the player still wants to. */
  async quitAnyway(): Promise<void> {
    await this.ask({ do: 'answer', button: 'Quit Anyway' });
    await this.quit();
  }

  /** Ends the app from one moment to the next. */
  async crash(): Promise<void> {
    this.program.kill('SIGKILL');
    await this.exit;
  }

  /** Ends only the page from one moment to the next, and waits until it is back. */
  async crashPage(): Promise<void> {
    const back = this.nextPage();
    process.kill(this.process('WebContent'), 'SIGKILL');
    await back;
  }

  /** The app and every process WebKit has started for it, with what they are there for. */
  processes(): { name: string; id: number }[] {
    const id = this.program.pid!;
    const services = execFileSync('launchctl', ['print', `pid/${id}`], { encoding: 'utf8' });
    // Others are listed as well, without a process.
    const lines = services.matchAll(/^\s+([1-9]\d*) .*com\.apple\.WebKit\.(\w+)/gm);
    return [{ name: 'App', id }, ...[...lines].map(([, id, name]) => ({ name: name!, id: +id! }))];
  }

  /** The process that does a part of WebKit's work. Without one, this fails. */
  process(name: 'GPU' | 'Networking' | 'WebContent'): number {
    return this.processes().find((process) => process.name === name)!.id;
  }

  /** Waits until the window has loaded a page and its scripts have run. */
  private async nextPage(): Promise<void> {
    // Before, WebKit may leave questions to the page without an answer.
    await new Promise<void>((resolve, reject) => {
      this.loaded = resolve;
      void this.exit.then((code) => reject(new Error(`The app has ended with ${code}`)));
    });
    // WebKit says a little too early that a page is there.
    await this.evaluate(
      () =>
        new Promise<void>((done) => {
          if (document.readyState === 'complete') done();
          else addEventListener('load', () => done());
        }),
    );
  }

  private text(): Promise<string> {
    return this.evaluate(() => document.body.innerText);
  }

  private async run<T, V extends unknown[]>(work: Work<T, V>, values: V, apart: boolean) {
    const given = JSON.stringify(values);
    const script = `return JSON.stringify((await (${work})(...${given})) ?? null)`;
    return JSON.parse((await this.ask({ do: 'evaluate', script, apart })) as string) as T;
  }

  private async ask(command: Command): Promise<unknown> {
    const id = ++this.asked;
    const answered = new Promise<Answer>((resolve) => this.answers.set(id, resolve));
    this.program.stdin!.write(`${JSON.stringify({ id, ...command })}\n`);
    const answer = await answered;
    this.answers.delete(id);
    if (answer.failed) throw new Error(answer.failed);
    return answer.value;
  }
}

/** How often to look whether something has happened, in milliseconds. */
const often = { intervals: [50] };

/** What the app does for the check. main.swift obeys. */
type Command =
  | { do: 'evaluate'; script: string; apart: boolean }
  | { do: 'open'; path: string }
  | { do: 'click'; x: number; y: number }
  | { do: 'pick' | 'photograph' | 'paste' | 'drop'; file: string }
  | { do: 'move'; frame: string }
  | { do: 'answer'; button: string }
  | { do: 'choose'; entry: string }
  | { do: 'find'; places: number[][] }
  | { do: 'press'; x: number; y: number; count: number }
  | { do: 'press key'; key: string }
  | { do: 'fill the screen'; filled: boolean; fails: boolean }
  | { do: 'cover'; covered: boolean }
  | { do: 'hesitate' | 'focus' | 'look' | 'buttons' | 'quit' | 'close' };

type Work<T, V extends unknown[]> = (...values: V) => T | Promise<T>;

type Answer = { value?: unknown; failed?: string };

interface Look {
  active: boolean;
  alpha: number;
  /** Whether a dialog for files is open. */
  dialog: boolean;
  frame: string;
  /** What the window is called. */
  title: string;
  /** All entries of the menu, and the key if it goes with ⌘. */
  menu: string[];
  /** Those among them that do nothing. */
  dead: string[];
  /** Those that the page does something for, without the keys. */
  own: string[];
  /** Those among them that are not grey. */
  ready: string[];
  /** Those among them with a tick. */
  ticked: string[];
}

/** What the page does for the menu, as the menu calls it in English, in the same order. */
export const ownEntries = [
  ...['Read In Games …', 'Save Progress …', 'Read In Progress …'],
  ...['Start', 'Practise', 'Play', 'Analyse', 'Profile', 'Back'],
  ...['Your Move', 'Hint', 'Show Solution', 'Take Back', 'Resign'],
  ...['To the Start', 'One Move Back', 'One Move Forward', 'To the End', 'Flip Board'],
  ...['Set Up Position …', 'Open Screenshot …', 'Start Over'],
];
