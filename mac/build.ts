import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { promisify } from 'node:util';
import { build, type Plugin } from 'vite';
import manifest from '../package.json' with { type: 'json' };

const run = promisify(execFile);
const root = join(import.meta.dirname, '..');

/** How styles and `src/parts/narrow.ts` ask whether the window is narrow. */
export const NARROW_ON_THE_WEBSITE = '(width < 35rem)';

/** The files that do. `pnpm test` fails when one is missing here or does not ask any more. */
export const filesThatKnowNarrow = [
  'src/App.svelte',
  'src/analysis/SetUp.svelte',
  'src/app.css',
  'src/frame/Bar.svelte',
  'src/home/Home.svelte',
  'src/parts/BoardAndList.svelte',
  'src/parts/BoardAndText.svelte',
  'src/parts/narrow.ts',
];

/** The oldest macOS the app runs on. WebKit has known `Map.groupBy` since then. */
const system = '14.4';

/**
 * Builds the Mac app, with a page of its own inside. Everything this needs comes with macOS or with
 * Apple's Command Line Tools, so nobody has to install Xcode.
 */
export async function buildApp(app: string): Promise<void> {
  const contents = join(app, 'Contents');
  const resources = join(contents, 'Resources');
  await mkdir(join(contents, 'MacOS'), { recursive: true });
  await mkdir(resources);
  await Promise.all([
    build({
      root,
      logLevel: 'warn',
      plugins: [tabsGoDownSooner()],
      build: { outDir: join(resources, 'web'), emptyOutDir: true },
    }),
    compile(join(contents, 'MacOS/Freibauer'), 'mac/Freibauer/main.swift'),
    drawIcon(join(resources, 'Freibauer.icns')),
    describe(join(contents, 'Info.plist')),
  ]);
  await sign(app);
}

/**
 * The buttons of the window take some of the bar at the top. So here, the tabs already go to the
 * bottom below 600 points, and not only below 560 as on the website. Conditions in styles know nothing
 * but the size of the window, so this has to change them, and the one that the code asks about.
 */
function tabsGoDownSooner(): Plugin {
  const found = new Set<string>();
  return {
    name: 'tabs-go-down-sooner',
    enforce: 'pre',
    transform(code, id) {
      const mayHaveIt =
        id.endsWith('.css') || (id.startsWith(join(root, 'src/')) && id.endsWith('.ts'));
      if (!mayHaveIt || !code.includes(NARROW_ON_THE_WEBSITE)) return undefined;
      found.add(relative(root, id.split('?')[0]!));
      return { code: code.replaceAll(NARROW_ON_THE_WEBSITE, '(width < 37.5rem)'), map: null };
    },
    buildEnd(error) {
      if (error) return;
      const missing = filesThatKnowNarrow.filter((file) => !found.has(file));
      if (missing.length > 0) {
        throw new Error(`${NARROW_ON_THE_WEBSITE} has not been changed in ${missing.join(', ')}`);
      }
    },
  };
}

/** Compiles the program that starts with the given file. */
export async function compile(
  program: string,
  main: string,
  options: string[] = [],
): Promise<void> {
  const folder = 'mac/Freibauer';
  const parts = (await readdir(join(root, folder))).filter((file) => file !== 'main.swift');
  const machine = process.arch === 'arm64' ? 'arm64' : 'x86_64';
  await run(
    'swiftc',
    [
      ...['-O', '-swift-version', '6', ...options],
      ...['-target', `${machine}-apple-macosx${system}`, '-module-name', 'Freibauer'],
      ...['-o', program, main, ...parts.map((file) => join(folder, file))],
    ],
    { cwd: root },
  );
}

/** Without a paid account at Apple, a signature only says that nothing has changed since then. */
export async function sign(app: string): Promise<void> {
  await run('codesign', ['--force', '--sign', '-', app]);
}

/** Draws the logo of the website in every size the system wants. */
async function drawIcon(icon: string): Promise<void> {
  const logo = await readFile(join(root, 'public/favicon.svg'), 'utf8');
  const work = await mkdtemp(join(tmpdir(), 'freibauer-icon-'));
  const icons = join(work, 'Freibauer.iconset');
  try {
    await mkdir(icons);
    const draw = async (name: string, side: number) => {
      const drawing = join(work, `${name}.svg`);
      // The logo is 32 wide. On a Mac, an icon takes up 824 of 1024 and leaves the rest free.
      const width = (32 * 1024) / 824;
      const edge = (32 - width) / 2;
      const size = `width="${side}" height="${side}" viewBox="${edge} ${edge} ${width} ${width}"`;
      await writeFile(drawing, logo.replace('viewBox="0 0 32 32"', size));
      const picture = join(icons, `icon_${name}.png`);
      await run('sips', ['--setProperty', 'format', 'png', drawing, '--out', picture]);
    };
    await Promise.all(
      [16, 32, 128, 256, 512].flatMap((side) => [
        draw(`${side}x${side}`, side),
        draw(`${side}x${side}@2x`, 2 * side),
      ]),
    );
    await run('iconutil', ['--convert', 'icns', icons, '--output', icon]);
  } finally {
    await rm(work, { recursive: true });
  }
}

/** Tells the system what kind of app this is. */
async function describe(file: string): Promise<void> {
  const properties = {
    CFBundleName: 'Freibauer',
    CFBundleIdentifier: 'io.github.zacdet.freibauer',
    CFBundleExecutable: 'Freibauer',
    CFBundleIconFile: 'Freibauer',
    CFBundlePackageType: 'APPL',
    CFBundleInfoDictionaryVersion: '6.0',
    CFBundleShortVersionString: manifest.version,
    CFBundleVersion: manifest.version,
    // The menu and the dialogs of the system come in these languages.
    CFBundleDevelopmentRegion: 'en',
    CFBundleLocalizations: ['en', 'de'],
    LSMinimumSystemVersion: system,
    LSApplicationCategoryType: 'public.app-category.board-games',
    // The app shows it in the window about itself, in every language.
    NSHumanReadableCopyright: manifest.license,
  };
  await writeFile(file, JSON.stringify(properties));
  await run('plutil', ['-convert', 'xml1', file]);
}
