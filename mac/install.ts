// Builds the Mac app and puts it into the folder for programs, or into another one:
// `pnpm mac:install ~/Applications`
import { execFileSync } from 'node:child_process';
import {
  accessSync,
  constants,
  existsSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { join } from 'node:path';
import { buildApp } from './build.ts';

const folder = findFolder(process.argv[2] ?? '/Applications');
const app = join(folder, 'Freibauer.app');

giveUpIfOpen();

// In the same folder, so that at the end the finished app only has to get its name.
const work = mkdtempSync(join(folder, '.freibauer-'));
process.on('exit', () => {
  try {
    rmSync(work, { recursive: true });
  } catch {
    // The system may protect an app from others, even from the one that has put it there.
    console.error(`The last version could not be deleted. It is in ${work}`);
  }
});

const [next, last] = [join(work, 'Freibauer.app'), join(work, 'last.app')];
await buildApp(next);
// Somebody may have opened it meanwhile.
giveUpIfOpen();
if (existsSync(app)) renameSync(app, last);
try {
  renameSync(next, app);
} catch (error) {
  if (existsSync(last)) renameSync(last, app);
  throw error;
}
console.log(`Freibauer is in ${folder}. Your progress stays where it is.`);

function findFolder(name: string): string {
  try {
    accessSync(name, constants.W_OK);
    return realpathSync(name);
  } catch {
    return giveUp(
      `Nothing can be put into ${name}. Try another folder, such as: pnpm mac:install ~/Applications`,
    );
  }
}

function giveUpIfOpen(): void {
  const programs = execFileSync('ps', ['-axo', 'comm='], { encoding: 'utf8' }).split('\n');
  if (programs.includes(join(app, 'Contents/MacOS/Freibauer'))) {
    giveUp('Freibauer is open. Quit it and try again.');
  }
}

function giveUp(reason: string): never {
  console.error(reason);
  process.exit(1);
}
