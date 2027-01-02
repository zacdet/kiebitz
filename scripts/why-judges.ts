/**
 * Tells whose verdicts count, before anybody counts them:
 *
 *     pnpm why:judges agent-1.jsonl agent-2.jsonl agent-3.jsonl
 *
 * It reads the logs that Claude Code keeps of its agents, and looks whether a judge has seen the
 * name of the branch or the titles of commits. Those may give the rules away. It never shows what
 * stands there, and nothing of what a judge has written. It ends with 1 if anybody does not count.
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { objectionTo, type Objection } from './judges';

const reasons: Record<Objection, string> = {
  'git from the start': 'has seen the branch or commits before the first answer',
  'git later on': 'has seen the branch or commits after the first answer',
  'asked git': 'has asked Git or GitHub',
  'unclear log': 'the log does not tell what this judge has seen',
};

const files = process.argv.slice(3);
if (!files.length) throw new Error('It needs the logs of the judges: pnpm why:judges a.jsonl');

for (const file of files) {
  const objection = objectionTo(read(file));
  if (objection) process.exitCode = 1;
  console.log(basename(file), objection ? `does not count: ${reasons[objection]}` : 'counts');
}

/** A file that is not there says as little as an empty one. */
function read(file: string): string {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}
