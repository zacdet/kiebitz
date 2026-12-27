/** Filled in by `vite.config.ts`. Both are empty if the code came without its history. */
declare const VERSION: {
  /** What this was built from. */
  commit: string;
  /** When that was made. */
  date: string;
};

export const { commit, date } = VERSION;

/**
 * Whether the website has another version by now. If there is no internet or the server answers with
 * an error, nobody can tell, and then it says no. The Mac app brings its own `version.json` along,
 * and `pnpm dev` has none.
 */
export async function isOutdated(): Promise<boolean> {
  try {
    const signal = AbortSignal.timeout(5000);
    const response = await fetch('./version.json', { cache: 'no-store', signal });
    const online: unknown = (await response.json()).commit;
    return response.ok && typeof online === 'string' && online !== commit;
  } catch {
    return false;
  }
}
