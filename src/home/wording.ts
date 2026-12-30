import type home from '../i18n/en/home';
import type practice from '../i18n/en/practice';
import type { Suggestion } from './suggestion';

/** How the start page puts a suggestion. */
export interface Wording {
  /** What it is called. */
  name: string;
  /** What the button does: begin it, or go on with it. */
  action: string;
  /** Where it begins. */
  address: string;
  /** One sentence on why it is next. */
  why: string;
}

/** Puts a suggestion into words, with the texts of the start page and the names of the exercises. */
export function wordingFor(
  suggestion: Suggestion,
  t: typeof home,
  names: typeof practice,
): Wording {
  switch (suggestion.kind) {
    case 'test': {
      const { left } = suggestion;
      const test = { name: names.test, address: '#test' };
      if (left === undefined) return { ...test, action: t.begin, why: t.test };
      const why = left === 1 ? t.lastOfTest : t.restOfTest.replace('{n}', `${left}`);
      return { ...test, action: t.goOn, why };
    }
    case 'mixed':
      return { name: t.mixed, action: t.begin, address: '#mixed', why: t.practised };
    case 'mistakes':
      return {
        name: names.mistakes,
        action: t.begin,
        address: '#practice/mistakes',
        why: t.due.replace('{n}', `${suggestion.due}`),
      };
    case 'game': {
      const { goesOn, opponent } = suggestion;
      return {
        name: t.game.replace('{n}', `${opponent}`),
        action: goesOn ? t.goOn : t.begin,
        address: '#play',
        why: (goesOn ? t.unfinished : t.suits).replace('{n}', `${opponent}`),
      };
    }
    case 'exercise': {
      const { area, exercise, why } = suggestion;
      const about = why === 'change' ? suggestion.from : area;
      return {
        name: `${names[area]}: ${names[exercise]}`,
        action: t.begin,
        address: `#practice/${exercise}`,
        why: t[why].replace('{area}', names[about]),
      };
    }
  }
}
