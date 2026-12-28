import { expect, test } from 'vitest';
import { faultAt, findFaults, withCheckpoints, withFault } from './faults.ts';

/** What the code looks like with each of its faults. */
const faulty = (code: string) => findFaults(code).map((fault) => withFault(code, fault));

test.each([
  ['a < b', 'a <= b'],
  ['a <= b', 'a < b'],
  ['a > b', 'a >= b'],
  ['a >= b', 'a > b'],
  ['a === b', 'a !== b'],
  ['a !== b', 'a === b'],
  ['a && b', 'a || b'],
  ['a || b', 'a && b'],
  ['(a) ?? b', '(a) '],
  ['a + b', 'a - b'],
  ['a - b', 'a + b'],
  ['a * b', 'a / b'],
  ['a / b', 'a * b'],
  ['a % b', 'a * b'],
  ['!a', 'a'],
  ['a++', 'a--'],
  ['--a', '++a'],
  ['true', 'false'],
  ['Math.min(a, b)', 'Math.max(a, b)'],
  ['Math.round(a)', 'Math.floor(a)'],
  ['a.some(b)', 'a.every(b)'],
  ['a.filter(b)', 'a'],
  ['a?.toSorted()', 'a'],
  ['(await a).slice(1)', '(await a)'],
  ['a ? 1 : 2', '!(a) ? 1 : 2'],
])('%s becomes %s', (code, fault) => {
  expect(faulty(`x([${code}])`)).toEqual([';', `x([${fault}])`]);
});

test('a statement is left out', () => {
  expect(faulty('if (a) go();')).toEqual(['if (!(a)) go();', 'if (a) ;']);
  expect(faulty('at = next;')).toEqual([';']);
  expect(faulty('at += 1;')).toEqual([';', 'at -= 1;']);
  expect(faulty('await save();')).toEqual([';']);
  expect(faulty('({ a } = b);')).toEqual([';']);
});

test('there is one fault for each thing that decides', () => {
  expect(faulty('if (a < b) {}')).toEqual(['if (a <= b) {}']);
  expect(faulty('while (!!a) {}')).toEqual(['while (!a) {}']);
  expect(faulty('if (a && !b) {}')).toEqual(['if (a || !b) {}', 'if (a && b) {}']);
});

test('what decides nothing has no fault', () => {
  expect(faulty('switch (a) { case b: c(); }')).toEqual(['switch (a) { case b: ; }']);
  expect(faulty("'use strict'; a();")).toEqual(["'use strict'; ;"]);
});

test('what would no longer be code is left out', () => {
  expect(faulty('const x = a+-b;')).toEqual([]);
});

test('text is never put together by subtraction', () => {
  expect(faulty("const x = 'a' + b + `c`;")).toEqual([]);
});

test('types, names and imports have no faults', () => {
  expect(faulty("import a from './a'; export * from './b';")).toEqual([]);
  expect(faulty('type A = 1 | true; interface B { c: true }')).toEqual([]);
  expect(faulty('const a: true = b as true; const c = { true: d }; let e = f<true>;')).toEqual([]);
});

const code = 'const a = 1;\nconst b = 2;\nconst c = a;\n';

test('a fault of one’s own needs a place that is there exactly once', () => {
  const fault = faultAt(code, 'a = 1', 'a = 2');
  expect(withFault(code, fault)).toBe('const a = 2;\nconst b = 2;\nconst c = a;\n');
  expect(() => faultAt(code, 'a = 3', 'a = 2')).toThrow('“a = 3” is not there');
  expect(() => faultAt(code, '', 'let')).toThrow('It has to be clear which text is meant');
  expect(() => faultAt(code, 'const', 'let')).toThrow('“const” is there 3 times: in lines 1, 2, 3');
});

test('a fault of one’s own has to change something, and still be code', () => {
  expect(() => faultAt(code, 'a = 1', 'a = 1')).toThrow('“a = 1” would stay as it is');
  expect(() => faultAt(code, 'a = 1', 'a = ')).toThrow(
    'With “a = ” instead of “a = 1”, it is no longer code',
  );
  // With the same name twice, nothing could load it.
  expect(() => faultAt(code, 'b =', 'a =')).toThrow('it is no longer code');
});

/** Runs code with a checkpoint for each of these faults, and says which of them it gets to. */
function reachedBy(code: string, faults = findFaults(code)): number[] {
  const reached = new Set<number>();
  const body = withCheckpoints(code, faults, (i) => `reached(${i})`);
  new Function('reached', body)((i: number) => reached.add(i));
  return [...reached].sort();
}

test('checkpoints say which faults the code gets to', () => {
  expect(reachedBy('const x = 1 < 2 ? 1 + 2 : 3 + 4;')).toEqual([0, 1]);
  expect(reachedBy('const f = (a) => a + 1; const g = (a) => a - 1; const x = g(1);')).toEqual([1]);
  expect(reachedBy('if (1 > 2) { const x = 1 + 1; }')).toEqual([0]);
  expect(reachedBy('let x; x = 1 < 2 ? 1 + 2 : 3 + 4;')).toEqual([0, 1, 2]);
});

test('checkpoints do not change what the code does', () => {
  const run = (code: string) =>
    new Function(`${withCheckpoints(code, findFaults(code), () => '0')}\nreturn result;`)();
  expect(run('const a = undefined; const result = a?.filter(1).map(2).length > 1;')).toBe(false);
  expect(run('let a = 0; for (let i = 0; i < 3; i++) a += i; const result = a;')).toBe(3);
  expect(
    run(
      'const o = { a: [1, 2], b() { return this.a.filter((x) => x > 1); } }; const result = o.b().length;',
    ),
  ).toBe(1);
  expect(run('const f = ({ a = true, b = !a } = {}) => a && !b; const result = f();')).toBe(true);
});

test('a fault of one’s own has a checkpoint as well, wherever it is', () => {
  const code = 'const f = () => { const a = 1; if (a > 1) { return a; } return 0; }; f();';
  const own = (place: string) => [faultAt(code, place, 'a')];
  expect(reachedBy(code, own('0'))).toEqual([0]);
  expect(reachedBy(code, [faultAt(code, 'return a;', '')])).toEqual([]);
  const remark = '// one\nconst a = 1;';
  expect(reachedBy(remark, [faultAt(remark, 'one', 'two')])).toEqual([0]);
  // The second place begins where the first one does, but is larger.
  const both = 'const f = () => 0; f() || f();';
  const faults = [faultAt(both, '||', '&&'), faultAt(both, 'f() || f();', '')];
  expect(reachedBy(both, faults)).toEqual([0, 1]);
  const label = 'switch (1) { case 2: break; }';
  expect(reachedBy(label, [faultAt(label, '2', '3')])).toEqual([0]);
  // The function runs, although the code never gets to the place where it is declared.
  const later = 'const f = () => { return g(); function g(a = 1) { return a; } }; f();';
  expect(reachedBy(later, [faultAt(later, '1', '2')])).toEqual([0]);
});

test('checkpoints stay out of what Svelte and Vite read before it runs', () => {
  const checked = (code: string, place: string) =>
    withCheckpoints(code, [faultAt(code, place, '0')], () => 'here()');
  expect(checked('let a = $state([]);', '[]')).toBe('here();let a = $state([]);');
  expect(checked('let a = $state.raw([]);', '[]')).toBe('here();let a = $state.raw([]);');
  expect(checked("const a = import.meta.glob('*', { eager: true });", 'true')).toBe(
    "const a = (here(), import.meta.glob('*', { eager: true }));",
  );
});
