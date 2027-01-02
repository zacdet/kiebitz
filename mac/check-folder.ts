import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const NAME = 'freibauer-check-';
const DAY = 24 * 60 * 60 * 1000;

/**
 * Makes the folder for a run of the Mac check. When a run fails, its folder stays for a closer look,
 * so this also removes those that are older than a day.
 */
export function newCheckFolder(parent: string): string {
  for (const name of readdirSync(parent)) {
    const folder = join(parent, name);
    if (name.startsWith(NAME) && isOld(folder) && !isAtWork(folder)) {
      try {
        rmSync(folder, { recursive: true, force: true });
      } catch {
        // Then it stays. That is no reason not to begin.
      }
    }
  }
  // WebKit cannot do anything with links, so this is where the folder really is.
  const folder = realpathSync(mkdtempSync(join(parent, NAME)));
  writeFileSync(join(folder, 'run'), String(process.pid));
  return folder;
}

function isOld(folder: string): boolean {
  // Another run may have removed it meanwhile.
  const state = statSync(folder, { throwIfNoEntry: false });
  return !!state && state.mtimeMs < Date.now() - DAY;
}

/** Whether the run that has made this folder has not ended yet. */
function isAtWork(folder: string): boolean {
  try {
    // The signal 0 does nothing, but it fails if there is no such program.
    return process.kill(Number(readFileSync(join(folder, 'run'), 'utf8')), 0);
  } catch {
    return false;
  }
}
