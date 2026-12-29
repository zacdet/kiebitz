import { expect, test } from 'vitest';
import { readParquet } from './parquet';

// Nothing here writes such files. So this one is put together by hand, from the descriptions of the
// formats. The examples that they work out are in it.

const bytes = (hex: string) => Buffer.from(hex.replaceAll(' ', ''), 'hex');

/** A number in the head of a part: doubled, and with seven bits in every byte, the lowest first. */
const number = (value: number) =>
  Buffer.from(value < 64 ? [value * 2] : [((value * 2) % 128) + 128, value >> 6]);

const text = (value: string) => Buffer.from([value.length, ...Buffer.from(value)]);
const nothing = Buffer.alloc(0);
const list = (type: number, items: Buffer[]) =>
  Buffer.concat([Buffer.from([items.length * 16 + type]), ...items]);

const [YES, NO, NUMBER, LONG, TEXT, LIST, STRUCTURE] = [1, 2, 5, 6, 8, 9, 12] as const;

/** The head of a part: fields with an id, a type and a value. An id only says how much higher it is. */
function structure(...fields: [id: number, type: number, value: Buffer][]): Buffer {
  const steps = fields.map(([id, type, value], i) =>
    Buffer.concat([Buffer.from([(id - (fields[i - 1]?.[0] ?? 0)) * 16 + type]), value]),
  );
  return Buffer.concat([...steps, Buffer.from([0])]);
}

/** A page with words, and one that says which of them stands in which row. */
const dictionary = (count: number, packed: Buffer) => page(2, 7, count, 0, packed);
const rows = (count: number, packed: Buffer, encoding = 8) => page(0, 5, count, encoding, packed);
const page = (kind: number, id: number, count: number, encoding: number, packed: Buffer) =>
  Buffer.concat([
    structure(
      [1, NUMBER, number(kind)],
      [3, NUMBER, number(packed.length)],
      [id, STRUCTURE, structure([1, NUMBER, number(count)], [2, NUMBER, number(encoding)])],
    ),
    packed,
  ]);

interface Kind {
  type?: number;
  packing?: number;
  encoding?: number;
}

function parquet(columns: Record<string, Buffer[]>, { type = 6, packing = 1 }: Kind = {}): Buffer {
  let at = 4;
  const heads = Object.entries(columns).map(([name, pages]) => {
    const { length } = Buffer.concat(pages);
    const head = structure(
      [1, NUMBER, number(type)],
      [3, LIST, list(TEXT, [text(name)])],
      [4, NUMBER, number(packing)],
      [7, LONG, number(length)],
      [11, LONG, number(at)],
      // Nobody needs these, but whoever reads on has to know where they end.
      [12, STRUCTURE, structure([3, LONG, number(64)], [7, YES, nothing], [8, NO, nothing])],
    );
    at += length;
    return structure([3, STRUCTURE, head]);
  });
  const group = structure([1, LIST, list(STRUCTURE, heads)]);
  const contents = structure([4, LIST, list(STRUCTURE, [group])]);
  const length = Buffer.alloc(4);
  length.writeUInt32LE(contents.length);
  const pages = Object.values(columns).flat();
  return Buffer.concat([Buffer.from('PAR1'), ...pages, contents, length, Buffer.from('PAR1')]);
}

/** Eight words: the one that Snappy explains itself with, and the letters from b to h. */
const words = dictionary(
  8,
  Buffer.concat([
    // 46 bytes. The first eleven are the length of a word and “xab”, then four that go two back.
    bytes('2e 18 07000000 78 6162 0102'),
    // The other 35 as they are
    bytes('88'),
    ...[...'bcdefgh'].map((letter) => Buffer.concat([bytes('01000000'), Buffer.from(letter)])),
  ]),
);
/** The numbers from 0 to 7 with three bits each, as the description of Parquet works them out. */
const fromZeroToSeven = '03 88c6fa';

test('reads what stands in every row, also where nothing does', () => {
  // Ten rows. There is something in the first eight and in the last one: 11111111 01.
  const isThere = '03000000 05 ff02';
  // Then the numbers of nine words: from 0 to 7, and once more 2.
  const found = bytes(`0e 34 ${isThere} 03 ${fromZeroToSeven} 02 02`);
  // A second column of nine times the same and nothing after that
  const same = Buffer.concat([
    dictionary(1, bytes('06 14 02000000 6465')),
    rows(10, bytes('0b 28 04000000 1201 0200 01 1200')),
  ]);
  expect(readParquet(parquet({ title: [words, rows(10, found)], lang: [same] }))).toEqual([
    { title: 'xababab', lang: 'de' },
    { title: 'b', lang: 'de' },
    { title: 'c', lang: 'de' },
    { title: 'd', lang: 'de' },
    { title: 'e', lang: 'de' },
    { title: 'f', lang: 'de' },
    { title: 'g', lang: 'de' },
    { title: 'h', lang: 'de' },
    { title: null, lang: 'de' },
    { title: 'c', lang: null },
  ]);
});

test('unpacks everything that Snappy does to a text', () => {
  const [abc, digits] = ['abcdefghijklmnopqrstuvwxyz', '0123456789'];
  const packed = Buffer.concat([
    // 512 bytes, and the first byte of that number only says that there is another one. The first 316
    // come as they are, the length of the word and many letters. Their number takes two bytes.
    bytes('8004 f43b01 fc010000'),
    Buffer.from(abc.repeat(12)),
    // The next 70 as well. Here, one byte is enough.
    bytes('f045'),
    Buffer.from(digits.repeat(7)),
    // Then 11 that are the same as 300 back, 64 as 350 back and 51 as 20 back. How far that is takes
    // another number of bytes each time.
    bytes('3d2c fe5e01 cb14000000'),
  ]);
  const once = rows(1, bytes('09 20 02000000 0201 01 0200'));
  const [first] = readParquet(parquet({ title: [dictionary(1, packed), once] }));
  expect(first!.title).toBe(
    `${abc.repeat(12)}${digits.repeat(7)}efghijklmno` +
      `rstuvwxyz${abc.repeat(2)}abc` +
      `${'jklmnopqrstuvwxyzabc'.repeat(2)}jklmnopqrst`,
  );
});

/** Two words, and three rows: the first one, the second one and the first one again. */
const letters = dictionary(2, bytes('0a 24 01000000 61 01000000 62'));
const three = bytes('09 20 02000000 0601 01 0302');

test.each([
  ['with something other than texts', { type: 2 }],
  ['that is packed in another way', { packing: 6 }],
  ['with texts that are not in a dictionary', { encoding: 0 }],
])('stops at a file %s', (_, { encoding, ...kind }: Kind) => {
  const file = (kind: Kind = {}, encoding?: number) =>
    parquet({ title: [letters, rows(3, three, encoding)] }, kind);
  expect(readParquet(file()).map(({ title }) => title)).toEqual(['a', 'b', 'a']);
  expect(() => readParquet(file(kind, encoding))).toThrow('of another kind');
});

test('stops at a file that is not complete', () => {
  // The last page has two bytes less than its head says.
  const file = parquet({ title: [letters, rows(3, three).subarray(0, -2)] });
  expect(() => readParquet(file)).toThrow('ends too early');
});
