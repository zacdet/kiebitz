import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { newCheckFolder } from './check-folder';

const HOUR = 60 * 60 * 1000;
let parent: string;

beforeEach(() => void (parent = mkdtempSync(join(tmpdir(), 'check-folder-test-'))));
afterEach(() => rmSync(parent, { recursive: true }));

/** Leaves a folder behind, as a run does that has failed. */
function leave(name: string, hoursAgo: number, run?: number): string {
  const folder = join(parent, name);
  mkdirSync(join(folder, 'results'), { recursive: true });
  if (run !== undefined) writeFileSync(join(folder, 'run'), String(run));
  const time = new Date(Date.now() - hoursAgo * HOUR);
  utimesSync(folder, time, time);
  return folder;
}

/** The number of a program that has ended. */
const ended = () => spawnSync(process.execPath, ['--version']).pid;

test('a new run removes what runs have left more than a day ago', () => {
  const old = [leave('freibauer-check-a', 25, ended()), leave('freibauer-check-b', 25)];
  const folder = newCheckFolder(parent);
  expect(old.filter(existsSync)).toEqual([]);
  expect(existsSync(folder)).toBe(true);
});

test('what is newer, still at work or not from a check stays', () => {
  const others = [
    leave('freibauer-check-new', 23, ended()),
    leave('freibauer-check-at-work', 25, process.pid),
    leave('something-else', 25),
    newCheckFolder(parent),
  ];
  const time = new Date(Date.now() - 25 * HOUR);
  utimesSync(others.at(-1)!, time, time);
  newCheckFolder(parent);
  expect(others.filter((folder) => !existsSync(folder))).toEqual([]);
});
