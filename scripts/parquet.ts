// Tables as Parquet files, https://parquet.apache.org/docs/file-format/. One of the collections comes
// as such a file. This reads no more of the format than that takes: columns with texts, each of them
// with a dictionary, packed with Snappy.

/** What stands in a row, by the names of the columns. Where there is no text, it is null. */
export type Row = Record<string, string | null>;

/** The numbers that the format has given to what this can read. */
const known = { texts: 6, snappy: 1, data: 0, dictionary: 2, byDictionary: 8 };

// The heads of all parts have numbers instead of names for their fields.

/** The end of the file: its groups of rows, and what there is to know about each column in them. */
interface Contents {
  4: { 1: { 3: Column }[] }[];
}

interface Column {
  /** What it holds */
  1: number;
  /** Its name. It is a list, because a column can lie within another. */
  3: Buffer[];
  /** How it is packed */
  4: number;
  /** How many bytes it takes up */
  7: number;
  /** Where it begins, with its dictionary. Without one, this is missing. */
  11?: number;
}

interface Page {
  /** Whether it is a dictionary or holds rows */
  1: number;
  /** How many bytes come after this head */
  3: number;
  /** How many rows it has, and how it says what stands in them */
  5?: { 1: number; 2: number };
}

export function readParquet(file: Buffer): Row[] {
  const contents = file.length - 8 - file.readUInt32LE(file.length - 8);
  const { 4: groups } = new Reader(file, contents).structure() as unknown as Contents;
  return groups.flatMap(({ 1: columns }) => {
    const read = columns.map(({ 3: column }): [string, (string | null)[]] => [
      column[3].join('.'),
      readColumn(file, column),
    ]);
    return read[0]![1].map((_, row) =>
      Object.fromEntries(read.map(([name, texts]) => [name, texts[row]!])),
    );
  });
}

function readColumn(file: Buffer, { 1: type, 4: packing, 7: length, 11: start }: Column) {
  if (type !== known.texts || packing !== known.snappy || start === undefined) throw unknown();
  const from = new Reader(file.subarray(0, start + length), start);
  let words: string[] = [];
  const texts: (string | null)[] = [];
  while (!from.isAtEnd) {
    const { 1: kind, 3: size, 5: rows } = from.structure() as unknown as Page;
    const page = new Reader(unpack(from.take(size)));
    if (kind === known.dictionary) {
      words = [];
      while (!page.isAtEnd) words.push(page.take(page.number(4)).toString());
    } else if (kind === known.data && rows?.[2] === known.byDictionary) {
      // First comes where there is a text at all, and then which one, only for those.
      const levels = new Reader(page.take(page.number(4)));
      const isThere = levels.numbers(rows[1], 1);
      const width = page.number(1);
      const which = page.numbers(isThere.filter(Boolean).length, width).values();
      for (const there of isThere) texts.push(there ? words[which.next().value!]! : null);
    } else throw unknown();
  }
  return texts;
}

const unknown = () => new Error('A Parquet file of another kind');

type Value = number | boolean | Buffer | Value[] | Structure;
interface Structure {
  [id: number]: Value;
}

/** Reads one thing after the other. */
class Reader {
  private readonly bytes: Buffer;
  private at: number;

  constructor(bytes: Buffer, at = 0) {
    this.bytes = bytes;
    this.at = at;
  }

  get isAtEnd(): boolean {
    return this.at >= this.bytes.length;
  }

  take(count: number): Buffer {
    if (this.at + count > this.bytes.length) throw new Error('The Parquet file ends too early');
    this.at += count;
    return this.bytes.subarray(this.at - count, this.at);
  }

  /** A number in so many bytes, the lowest one first. */
  number(bytes: number): number {
    return bytes === 0 ? 0 : this.take(bytes).readUIntLE(0, bytes);
  }

  /** A number in as many bytes as it needs. Each has seven bits of it and says if there are more. */
  length(): number {
    const byte = this.number(1);
    return byte < 128 ? byte : byte - 128 + this.length() * 128;
  }

  /**
   * So many small numbers of so many bits each. They come in runs: one number that is there several
   * times, or different ones, always eight together.
   */
  numbers(count: number, width: number): number[] {
    const all: number[] = [];
    while (all.length < count) {
      const run = this.length();
      if (run % 2 === 0) {
        const value = this.number(Math.ceil(width / 8));
        for (let i = 0; i < run / 2; i++) all.push(value);
        continue;
      }
      const eights = (run - 1) / 2;
      const bits = this.take(eights * width);
      for (let i = 0; i < eights * 8; i++) {
        let value = 0;
        for (let bit = (i + 1) * width - 1; bit >= i * width; bit--) {
          value = value * 2 + ((bits[bit >> 3]! >> (bit & 7)) & 1);
        }
        all.push(value);
      }
    }
    // The last eight are filled up.
    return all.slice(0, count);
  }

  /** The head of a part, as Thrift writes it in its compact form. */
  structure(): Structure {
    const fields: Structure = {};
    let id = 0;
    for (let head = this.number(1); head; head = this.number(1)) {
      // How much higher the id is than the last one. If it is too much for that, it comes by itself.
      id = head >> 4 ? id + (head >> 4) : this.signed();
      fields[id] = this.value(head & 15);
    }
    return fields;
  }

  private value(type: number): Value {
    if (type <= 2) return type === 1;
    if (type <= 6) return this.signed();
    if (type === 8) return this.take(this.length());
    if (type === 9) {
      const head = this.number(1);
      const count = head >> 4 === 15 ? this.length() : head >> 4;
      return Array.from({ length: count }, () => this.value(head & 15));
    }
    if (type === 12) return this.structure();
    throw unknown();
  }

  /** A number that may be below zero: 0, -1, 1, -2, 2 and so on. */
  private signed(): number {
    const value = this.length();
    return value % 2 ? -(value + 1) / 2 : value / 2;
  }
}

/** Unpacks Snappy, https://github.com/google/snappy/blob/main/format_description.txt */
function unpack(packed: Buffer): Buffer {
  const from = new Reader(packed);
  const plain = Buffer.alloc(from.length());
  let at = 0;
  while (!from.isAtEnd) {
    const tag = from.number(1);
    const [kind, rest] = [tag & 3, tag >> 2];
    if (kind === 0) {
      // Bytes as they are. If there are more than 60, their number has bytes of its own.
      const length = 1 + (rest < 60 ? rest : from.number(rest - 59));
      at += from.take(length).copy(plain, at);
      continue;
    }
    // The same bytes as so many back. It may go on with what it has only just written.
    const length = kind === 1 ? 4 + (rest & 7) : 1 + rest;
    const back = kind === 1 ? (rest >> 3) * 256 + from.number(1) : from.number(kind === 2 ? 2 : 4);
    for (let i = 0; i < length; i++, at++) plain[at] = plain[at - back]!;
  }
  return plain;
}
