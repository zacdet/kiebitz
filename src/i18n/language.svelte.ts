/** The languages the app speaks, each by its own name. */
export const languages = { de: 'Deutsch', en: 'English' };

export type Language = keyof typeof languages;

/** The first of the wanted languages that the app speaks. Everyone else gets English. */
export function preferredLanguage(wanted: readonly string[]): Language {
  for (const tag of wanted) {
    const code = tag.toLowerCase().split('-')[0]!;
    if (Object.hasOwn(languages, code)) return code as Language;
  }
  return 'en';
}

/** The language the app is speaking at the moment. */
export const language = $state({ current: preferredLanguage(navigator.languages) });

/**
 * Picks the texts of the current language. Each area has one file per language and is only named
 * where it is used, so areas can be added side by side:
 *
 *     const t = $derived(texts({ de, en }));
 */
export function texts<T>(inEachLanguage: Record<Language, T>): T {
  return inEachLanguage[language.current];
}

/** What a file has to provide when `T` is the file of another language. */
export type SameTexts<T> = Record<keyof T, string>;
