import { describe, expect, test } from 'vitest';
import { objectionTo } from './judges';

const task = { type: 'user', message: { content: 'You judge sentences about chess.' } };
const told = (context: unknown) => ({
  type: 'attachment',
  attachment: { type: 'session_context', context },
});
const nothing = told({});
const git = told({ gitStatus: 'Current branch: feat/1-a\n\nRecent commits:\nabc1234 A rule' });
const answer = { type: 'assistant', message: { content: [{ type: 'text', text: 'Done' }] } };
const error = { ...answer, isApiErrorMessage: true };
const call = (input: object) => ({
  type: 'assistant',
  message: { content: [{ type: 'tool_use', input }] },
});
const log = (...entries: object[]) => entries.map((entry) => `${JSON.stringify(entry)}\n`).join('');

describe('the log of a judge', () => {
  test('counts if nobody has told them about Git', () => {
    expect(objectionTo(log(task, nothing, answer, nothing, answer))).toBeUndefined();
  });

  test('does not count if the state of Git was there before the first answer', () => {
    expect(objectionTo(log(task, git, answer))).toBe('git from the start');
  });

  test('does not count if it came in later, as after a summary', () => {
    expect(objectionTo(log(task, nothing, answer, git, answer))).toBe('git later on');
  });

  test('says what came first', () => {
    expect(objectionTo(log(task, git, answer, git, call({ command: 'git log' })))).toBe(
      'git from the start',
    );
  });

  test('does not count if the state of Git stands anywhere else', () => {
    const elsewhere = { type: 'user', message: { content: 'Recent commits:\nabc1234 A rule' } };
    expect(objectionTo(log(task, nothing, answer, elsewhere))).toBe('git later on');
    const renamed = told({ repository: 'Current branch: main' });
    expect(objectionTo(log(task, renamed, answer))).toBe('git from the start');
    const reworded = told({ gitStatus: 'On main, clean' });
    expect(objectionTo(log(task, reworded, answer))).toBe('git from the start');
  });

  test.each([
    'git log -5',
    'cd /a && git status',
    'x=$(git branch)',
    '/usr/bin/git -C /a log',
    'bash -c "git diff"',
    'gh pr list',
    'cat /a/.git/HEAD',
  ])('does not count if they call %s', (command) => {
    expect(objectionTo(log(task, nothing, call({ command })))).toBe('asked git');
  });

  test('does not count if they open a file of Git', () => {
    expect(objectionTo(log(task, nothing, call({ file_path: '/a/.git/HEAD' })))).toBe('asked git');
  });

  test.each(['cat sheet.txt', 'python3 digit log', 'echo "no git here"', 'cat .github.txt'])(
    'still counts after %s',
    (command) => {
      expect(objectionTo(log(task, nothing, call({ command })))).toBeUndefined();
    },
  );

  test.each([
    ['is empty', ''],
    ['is no JSON', 'Done\n'],
    ['breaks off in the middle of a line', log(task, nothing, answer) + '{"type":'],
    ['has something else than entries', 'null\n'],
    ['has no answer', log(task, nothing)],
    ['has only an error instead of an answer', log(task, nothing, error)],
    ['has only an empty answer', log(task, nothing, { ...answer, message: { content: [] } })],
    ['does not say what the judge was told', log(task, answer)],
    ['says it in words', log(task, told('On main, clean'), answer)],
    ['says something unknown', log(task, told({ git: { branch: 'main' } }), answer)],
    ['has a line of no kind', log(task, nothing, answer, { note: 'On main' })],
  ])('does not count if it %s', (_, text) => {
    expect(objectionTo(text)).toBe('unclear log');
  });
});
