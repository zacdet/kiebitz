/** The languages the app speaks, each by its own name. */
export const languages = { de: 'Deutsch', en: 'English' };

export type Language = keyof typeof languages;

const isLanguage = (code: string): code is Language => Object.hasOwn(languages, code);

/** The first of the wanted languages that the app speaks. Everyone else gets English. */
export function preferredLanguage(wanted: readonly string[]): Language {
  for (const tag of wanted) {
    const code = tag.toLowerCase().split('-')[0]!;
    if (isLanguage(code)) return code;
  }
  return 'en';
}

/**
 * Where the device keeps the language that the player has chosen. It is no part of progress. And the
 * page needs it at once, before it shows anything, while the databases would take a moment.
 */
const CHOSEN = 'freibauer.language';

/** What the player has chosen, if they have, if the browser tells, and if the app speaks it. */
function chosen(): Language | undefined {
  try {
    // Unit tests have no `window`. If they asked for `localStorage` alone, Node would print a warning.
    const kept = window.localStorage.getItem(CHOSEN) ?? '';
    return isLanguage(kept) ? kept : undefined;
  } catch {
    return undefined;
  }
}

let current = $state(chosen() ?? preferredLanguage(navigator.languages));

/**
 * The language the app is speaking at the moment. Setting it also keeps it for the next start, because
 * only the player does that. As long as they have not chosen any, every start asks the browser.
 */
export const language = {
  get current(): Language {
    return current;
  },
  set current(wanted: Language) {
    current = wanted;
    try {
      window.localStorage.setItem(CHOSEN, wanted);
    } catch {
      // Without room for that, or if the browser forbids it, it only lasts until the app ends.
    }
  },
};

/**
 * Picks the texts of the current language. Each part of the app has one file per language and is
 * only named where it is used, so new parts can be added side by side:
 *
 *     const t = $derived(texts({ de, en }));
 */
export function texts<T>(inEachLanguage: Record<Language, T>): T {
  return inEachLanguage[language.current];
}
