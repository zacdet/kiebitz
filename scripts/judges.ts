/** Finds out from the log of a judge whether they have seen what the project is working on. */

/** Why the verdicts of a judge do not count. */
export type Objection =
  /** The state of Git was there before their first answer. */
  | 'git from the start'
  /** It came in later, such as after a summary. */
  | 'git later on'
  /** They have asked for it themselves. */
  | 'asked git'
  /** Nobody can tell from this log, so it does not count either. */
  | 'unclear log';

/** How Claude Code begins the state of Git, wherever it puts it. */
const stateOfGit = /Current branch: |Recent commits:/;

/** What tells a judge about branches and commits: a command of Git or GitHub, or the files of Git. */
const asksGit =
  /\bgit\s+(-\S+\s+(\/\S+\s+)?)*(log|status|branch|show|diff|reflog|blame|rev-parse|worktree)\b|\bgh\s+(pr|issue|api|repo|run)\b|\.git\//;

/** Reads the log that Claude Code keeps of an agent, with one JSON object on every line. */
export function objectionTo(log: string): Objection | undefined {
  let hasAnswered = false;
  let isTold = false;
  let objection: Objection | undefined;
  for (const text of log.split('\n')) {
    if (!text.trim()) continue;
    const line = read(text);
    if (!line) return 'unclear log';
    if (line.type === 'assistant') {
      const parts = line.message?.content;
      // Claude Code writes an error of the connection down as if it were an answer.
      if (line.isApiErrorMessage || !Array.isArray(parts) || !parts.length) continue;
      hasAnswered = true;
      if (parts.some(isAskingGit)) objection ??= 'asked git';
      continue;
    }
    const isContext = line.attachment?.type === 'session_context';
    const context = line.attachment?.context;
    if (stateOfGit.test(text) || (isContext && hasGitStatus(context))) {
      objection ??= hasAnswered ? 'git later on' : 'git from the start';
    } else if (isContext) {
      // Here Claude Code says what it has told the agent about the project. Outside of any Git
      // repository that is nothing, and for anything else this check has to learn what it means.
      if (!isEmpty(context)) return 'unclear log';
      isTold = true;
    }
  }
  return objection ?? (hasAnswered && isTold ? undefined : 'unclear log');
}

interface LogLine {
  type?: string;
  attachment?: { type?: string; context?: unknown };
  message?: { content?: unknown };
  isApiErrorMessage?: boolean;
}

function read(text: string): LogLine | undefined {
  try {
    const line: unknown = JSON.parse(text);
    return isObject(line) && typeof line.type === 'string' ? line : undefined;
  } catch {
    return undefined;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isEmpty = (context: unknown) => isObject(context) && !Object.keys(context).length;

const hasGitStatus = (context: unknown) => isObject(context) && !!context.gitStatus;

/** Whether a part of an answer runs a command that asks Git, or opens one of its files. */
function isAskingGit(part: unknown): boolean {
  const input = isObject(part) && part.type === 'tool_use' ? part.input : undefined;
  if (!isObject(input)) return false;
  return [input.command, input.file_path].some((it) => typeof it === 'string' && asksGit.test(it));
}
