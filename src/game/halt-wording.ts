import type { Blunder } from '../blunder/blunder';
import type aftermath from '../i18n/en/aftermath';
import type halt from '../i18n/en/halt';
import type why from '../i18n/en/why';
import { sentence } from '../why/sentence';
import type { Halting } from './halting';

/** The texts of everything that has to do with a halt. */
export interface HaltTexts {
  halt: typeof halt;
  aftermath: typeof aftermath;
  why: typeof why;
}

/** What the blunder costs, as soon as that is known, and below it what the board shows. */
export function describeHalt(halting: Halting, t: HaltTexts): string {
  const { halt, aftermath } = t;
  const { choices, cost, shows } = halting;
  const what = {
    blunder: halt.blunder,
    reply: aftermath.reply,
    continuation: aftermath.continuation,
    solution: halt.solution,
    // It is up to the player, who may already have seen a better one.
    nothing: choices.solution ? halt.search : halt.yourTurn,
  }[shows];
  return cost ? `${describeCost(cost, t)}\n${what}` : what;
}

/** What a blunder costs. */
export const describeCost = (cost: Blunder['cost'], { halt, aftermath }: HaltTexts): string =>
  cost === 'draw' ? halt.draw : aftermath[cost];

/** The one sentence about why it was wrong. */
export function whyHalt({ says }: Halting, { halt, why }: HaltTexts): string {
  if (!says) return '';
  if (says === 'open' || says === 'missed') return halt[says];
  return sentence(says, why);
}
