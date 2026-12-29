import type home from '../i18n/en/home';
import type practice from '../i18n/en/practice';
import type { Suggestion } from './suggestion';

/** How the start page puts a suggestion. */
export interface Wording {
  /** What it is called. */
  name: string;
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
      if (left === undefined) return { name: t.beginTest, address: '#test', why: t.test };
      const why = left === 1 ? t.lastOfTest : t.restOfTest.replace('{n}', `${left}`);
      return { name: t.goOnWithTest, address: '#test', why };
    }
    case 'mixed':
      return { name: t.mixed, address: '#mixed', why: t.practised };
    case 'mistakes':
      return {
        name: names.mistakes,
        address: '#practice/mistakes',
        why: t.due.replace('{n}', `${suggestion.due}`),
      };
    case 'game': {
      const { goesOn, opponent } = suggestion;
      return {
        name: goesOn ? t.goOnWithGame : t.game.replace('{n}', `${opponent}`),
        address: '#play',
        why: (goesOn ? t.unfinished : t.suits).replace('{n}', `${opponent}`),
      };
    }
    case 'exercise': {
      const { area, exercise, why } = suggestion;
      const about = why === 'change' ? suggestion.from : area;
      return {
        name: `${names[area]}: ${names[exercise]}`,
        address: `#practice/${exercise}`,
        why: t[why].replace('{area}', names[about]),
      };
    }
  }
}
