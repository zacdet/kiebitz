// Builds the Mac app and puts it into the folder for programs, or into another one:
// `pnpm mac:install ~/Applications`
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from './build.ts';

const folder = realpathSync(process.argv[2] ?? '/Applications');
const app = join(folder, 'Freibauer.app');

const programs = execFileSync('ps', ['-axo', 'comm='], { encoding: 'utf8' }).split('\n');
if (programs.includes(join(app, 'Contents/MacOS/Freibauer'))) {
  console.error('Freibauer is open. Quit it and try again.');
  process.exit(1);
}

// In the same folder, so that at the end the finished app only has to get its name.
const work = mkdtempSync(join(folder, '.freibauer-'));
try {
  const [next, last] = [join(work, 'Freibauer.app'), join(work, 'last.app')];
  await buildApp(next);
  if (existsSync(app)) renameSync(app, last);
  try {
    renameSync(next, app);
  } catch (error) {
    if (existsSync(last)) renameSync(last, app);
    throw error;
  }
} finally {
  rmSync(work, { recursive: true });
}
console.log(`Freibauer is in ${folder}. Your progress stays where it is.`);
