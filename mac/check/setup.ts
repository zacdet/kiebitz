import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { build } from 'vite';
import { engineFile } from '../../scripts/engine-file.ts';
import { buildApp, compile, sign } from '../build.ts';
import { checked, folder, shipped } from './app.ts';

/** Builds the app, and from it the one the check can control. Returns what is to do at the end. */
export default async function setup(): Promise<() => void> {
  const before = stateOfDataFolder();
  await buildBoth();
  return () => {
    removeTraces();
    if (stateOfDataFolder() !== before) {
      throw new Error(`Something has changed in ${dataFolder}. Was Freibauer open meanwhile?`);
    }
    console.log(
      `\n  The data folder of the real app is ${before ? 'unchanged' : 'still not there'}`,
    );
  };
}

/** Where the real app keeps the player's progress. The check never touches it. */
const dataFolder = join(homedir(), 'Library/Application Support/Freibauer');

/** What anybody who writes into the data folder of the real app would change. */
function stateOfDataFolder(): string {
  if (!existsSync(dataFolder)) return '';
  const files = readdirSync(dataFolder, { recursive: true, encoding: 'utf8' }).sort();
  const states = files.map((file) => {
    const { size, mtimeMs } = statSync(join(dataFolder, file));
    return { file, size, mtimeMs };
  });
  return JSON.stringify(states);
}

/**
 * The system keeps the settings of an app under its identifier, whatever its home is. So every run
 * has one of its own.
 */
const identifier = `io.github.zacdet.${basename(folder)}`;

/**
 * Removes what the system keeps under it: settings, and what WebKit has put away for drawing. A few
 * empty folders for temporary files stay, because the system protects most of them. They are gone
 * after its next start.
 */
function removeTraces(): void {
  spawnSync('defaults', ['delete', identifier]);
  rmSync(join(homedir(), 'Library/Preferences', `${identifier}.plist`), { force: true });
  const caches = execFileSync('getconf', ['DARWIN_USER_CACHE_DIR'], { encoding: 'utf8' }).trim();
  for (const name of readdirSync(caches)) {
    if (name.endsWith(identifier)) rmSync(join(caches, name), { recursive: true, force: true });
  }
}

async function buildBoth(): Promise<void> {
  const program = join(folder, 'program');
  await Promise.all([
    buildApp(shipped),
    compile(program, 'mac/check/main.swift', ['-warnings-as-errors']),
  ]);
  cpSync(shipped, checked, { recursive: true });
  cpSync(program, join(checked, 'Contents/MacOS/Freibauer'));
  await buildPages(join(checked, 'Contents/Resources/web/check'));
  const describe = (...change: string[]) =>
    execFileSync('plutil', [...change, join(checked, 'Contents/Info.plist')]);
  describe('-replace', 'CFBundleIdentifier', '-string', identifier);
  // It is not in the Dock and never takes the focus.
  describe('-insert', 'LSUIElement', '-bool', 'true');
  await sign(checked);
}

/** Builds pages of the check's own, next to the page of the app. */
async function buildPages(pages: string): Promise<void> {
  const root = join(import.meta.dirname, 'pages');
  await build({
    configFile: false,
    // The progress of the app wants to know which version this is. Here it does not matter.
    define: { VERSION: JSON.stringify({ commit: '', date: '' }) },
    plugins: [engineFile()],
    root,
    base: './',
    logLevel: 'warn',
    build: {
      outDir: pages,
      emptyOutDir: true,
      rolldownOptions: {
        input: ['engine.html', 'progress.html', 'storage.html'].map((page) => join(root, page)),
      },
    },
  });
  // The chess engine is a worker with WebAssembly as well. It gets to know in its own address where
  // that is. The first bytes are always the same, and this one has nothing else.
  writeFileSync(join(pages, 'nothing.wasm'), Uint8Array.of(0, 0x61, 0x73, 0x6d, 1, 0, 0, 0));
  const program = 'WebAssembly.compileStreaming(fetch(location.hash.slice(1)))';
  writeFileSync(
    join(pages, 'worker.js'),
    `${program}.then(() => 'ready', String).then(postMessage);`,
  );
}
