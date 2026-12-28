import { parseAst } from 'vite';

/** A small fault: what stands at this place of the code, and what is to stand there instead. */
export interface Fault {
  start: number;
  end: number;
  instead: string;
}

/** What there is to know about a part of the code. Most parts have only some of it. */
interface Node {
  type: string;
  start: number;
  end: number;
  argument?: Node;
  callee?: Node;
  directive?: string;
  expression?: Node;
  left?: Node;
  name?: string;
  object?: Node;
  operator?: string;
  parameter?: Node;
  prefix?: boolean;
  property?: Node;
  right?: Node;
  test?: Node;
  value?: unknown;
}

/** What stands there instead of an operator or a method. */
const replacements = new Map([
  ['<', '<='],
  ['<=', '<'],
  ['>', '>='],
  ['>=', '>'],
  ['===', '!=='],
  ['!==', '==='],
  ['&&', '||'],
  ['||', '&&'],
  ['+', '-'],
  ['-', '+'],
  ['*', '/'],
  ['/', '*'],
  ['%', '*'],
  ['+=', '-='],
  ['-=', '+='],
  ['*=', '/='],
  ['/=', '*='],
  ['++', '--'],
  ['--', '++'],
  ['every', 'some'],
  ['some', 'every'],
  ['ceil', 'floor'],
  ['floor', 'ceil'],
  ['max', 'min'],
  ['min', 'max'],
  ['round', 'floor'],
]);

/** Without these methods the code goes on, but with too much or in the wrong order. */
const dispensable = ['filter', 'reverse', 'slice', 'sort', 'toReversed', 'toSorted'];

/** Finds the places of the code where it is easy to go wrong, and one fault for each of them. */
export function findFaults(code: string): Fault[] {
  const faults: Fault[] = [];
  const add = (start: number, end: number, instead: string) => faults.push({ start, end, instead });

  for (const { node, parent } of walk({ node: parse(code) })) {
    const { type, start, end, operator = '', left, right, argument, callee, test } = node;
    const replacement = replacements.get(operator);
    /** Replaces the first such operator after a position. */
    const replaceAfter = (position: number) => {
      const at = code.indexOf(operator, position);
      if (replacement) add(at, at + operator.length, replacement);
    };

    if (operator === '??') {
      add(code.indexOf(operator, left!.end), end, '');
    } else if (operator === '!') {
      if (parent?.operator !== '!') add(start, start + 1, '');
    } else if (type === 'UpdateExpression') {
      replaceAfter(node.prefix ? start : argument!.end);
    } else if (left && right && !(operator === '+' && (isText(left) || isText(right)))) {
      replaceAfter(left.end);
    } else if (type === 'Literal' && typeof node.value === 'boolean') {
      add(start, end, `${!node.value}`);
    } else if (type === 'CallExpression' && callee!.property) {
      const { property } = callee!;
      const { name = '' } = property!;
      if (dispensable.includes(name)) add(code.slice(0, property!.start).search(/\??\.$/), end, '');
      if (replacements.has(name)) {
        add(property!.start, property!.end, replacements.get(name)!);
      }
    } else if (type === 'ExpressionStatement' && !node.directive) {
      add(start, end, ';');
    } else if (
      test &&
      type !== 'SwitchCase' &&
      test.operator !== '!' &&
      !replacements.has(`${test.operator}`)
    ) {
      // Any other condition has a fault of its own already.
      add(test.start, test.end, `!(${code.slice(test.start, test.end)})`);
    }
  }
  return faults.filter((fault) => canBeLoaded(withFault(code, fault)));
}

/** The code with a fault in it. */
export const withFault = (code: string, { start, end, instead }: Fault): string =>
  code.slice(0, start) + instead + code.slice(end);

/** The line in which a position is, counted from 1. */
export const lineAt = (code: string, position: number): number =>
  code.slice(0, position).split('\n').length;

/** A fault that somebody has thought up: a text of the code, and what is to stand there instead. */
export function faultAt(code: string, place: string, instead: string): Fault {
  if (!place) throw new Error('It has to be clear which text is meant');
  const starts: number[] = [];
  for (let at = code.indexOf(place); at >= 0; at = code.indexOf(place, at + 1)) starts.push(at);
  const [start, second] = starts;
  if (start === undefined) throw new Error(`“${place}” is not there`);
  if (second !== undefined) {
    const lines = starts.map((at) => lineAt(code, at)).join(', ');
    throw new Error(`“${place}” is there ${starts.length} times: in lines ${lines}`);
  }
  if (instead === place) throw new Error(`“${place}” would stay as it is`);
  const fault = { start, end: start + place.length, instead };
  if (!canBeLoaded(withFault(code, fault))) {
    throw new Error(`With “${instead}” instead of “${place}”, it is no longer code`);
  }
  return fault;
}

/**
 * The same code with a checkpoint for each fault: every time it gets there, or at least close to it,
 * it calls something, for example `reached(3)`. Apart from this, it does what it did before.
 */
export function withCheckpoints(
  code: string,
  faults: Fault[],
  callFor: (i: number) => string,
): string {
  const nodes = [...walk({ node: parse(code) })].filter(canHaveCheckpoint).map(({ node }) => node);
  const inserts = faults
    .map(({ start, end }, i) => ({
      index: nodes.findLastIndex((node) => node.start <= start && end <= node.end),
      call: callFor(i),
    }))
    // Where two parts of the code begin together, the larger one comes first.
    .sort((a, b) => a.index - b.index)
    .flatMap(({ index, call }) => {
      const node = nodes[index];
      if (!node || !canBeWrapped(node)) return [{ at: node?.start ?? 0, text: `${call};` }];
      return [
        { at: node.start, text: `(${call}, ` },
        { at: node.end, text: ')' },
      ];
    })
    .sort((a, b) => a.at - b.at);
  let from = 0;
  const parts = inserts.map(({ at, text }) => code.slice(from, (from = at)) + text);
  return parts.join('') + code.slice(from);
}

interface Visit {
  node: Node;
  parent?: Node;
  /** Whether a question mark before it may end it early, as in `a?.b.c`. */
  isInChain?: boolean;
  /** Whether Vite reads it before it runs, so that nothing else may stand there. */
  isForVite?: boolean;
}

/** All parts of the code, each before what is in it. Types are left out. */
function* walk(visit: Visit): Generator<Visit> {
  yield visit;
  const { node, isInChain, isForVite } = visit;
  for (const child of Object.values(node).flat()) {
    if (!isNode(child)) continue;
    if (child.type.startsWith('TS') && !child.expression && !child.parameter) continue;
    const goesOn = [node.object, node.callee, node.expression].includes(child);
    yield* walk({
      node: child,
      parent: node,
      isInChain: node.type === 'ChainExpression' || (isInChain && goesOn),
      isForVite: isForVite || node.callee?.object?.type === 'MetaProperty',
    });
  }
}

const parse = (code: string): Node => parseAst(code, { lang: 'ts' }) as Node;

/** If a file cannot even be loaded, every test fails, whatever it looks at. */
function canBeLoaded(code: string): boolean {
  try {
    // Without this option, nobody would say that a name is there twice.
    return !!parseAst(code, { lang: 'ts', showSemanticErrors: true });
  } catch {
    return false;
  }
}

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && 'type' in value && 'start' in value;

const isText = ({ type, value }: Node): boolean =>
  type === 'TemplateLiteral' || typeof value === 'string';

/** Whether it does the same in brackets, after a call of something else. */
const canBeWrapped = ({ type, value }: Node): boolean =>
  typeof value === 'boolean' ||
  [
    'AssignmentExpression',
    'AwaitExpression',
    'BinaryExpression',
    'CallExpression',
    'ChainExpression',
    'ConditionalExpression',
    'LogicalExpression',
    'UnaryExpression',
    'UpdateExpression',
  ].includes(type);

/** Whether a checkpoint can be put around it, or before it if it is a statement in a list. */
function canHaveCheckpoint({ node, parent, isInChain, isForVite }: Visit): boolean {
  if (isInChain || isForVite) return false;
  if (canBeWrapped(node)) {
    // Svelte demands its runes, such as `$state()`, in certain places.
    return !(node.callee?.object ?? node.callee)?.name?.startsWith('$');
  }
  // A function also runs if the code never gets to the place where it is declared.
  if (node.type === 'FunctionDeclaration' || node === parent?.test) return false;
  return ['Program', 'BlockStatement', 'StaticBlock', 'SwitchCase'].includes(`${parent?.type}`);
}
