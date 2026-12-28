import { expect, test } from 'vitest';
import { chance } from '../engine/chance';
import { readFinding, type WrittenFinding } from '../why/cases.test-support';
import cases from './cases.json';
import type { Case } from './cases.test-support';

const move = ({ moves }: WrittenFinding) => moves.split(' ')[0];
const chances = (finding: WrittenFinding) => chance(readFinding(finding).score);

test.each(cases as Case[])(
  'the best move is hardly worse than the one that takes ten times as long to find: $fen',
  ({ found: [best], longer }) => {
    const longerSays = longer.find((finding) => move(finding) === move(best!));
    expect(longerSays).toBeDefined();
    expect(chances(longer[0]!) - chances(longerSays!)).toBeLessThanOrEqual(2);
  },
);
