import { languages } from './language.svelte';

/** The texts of all files, by path: "./de/board.ts". */
type Files = Record<string, Record<string, string>>;

/** Lists the texts that some language lacks, as "de/board: flip". */
export function missingTexts(files: Files): string[] {
  const nameOf = (path: string) => path.split('/').pop()!;
  const areas = Map.groupBy(Object.keys(files), nameOf);
  return Object.keys(languages).flatMap((language) =>
    [...areas].flatMap(([name, paths]) => {
      const keys = new Set(paths.flatMap((path) => Object.keys(files[path]!)));
      const texts = files[`./${language}/${name}`] ?? {};
      return [...keys]
        .filter((key) => !texts[key]?.trim())
        .map((key) => `${language}/${name.replace('.ts', '')}: ${key}`);
    }),
  );
}
