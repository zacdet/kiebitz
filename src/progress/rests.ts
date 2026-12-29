/** After so many bytes or characters, the page rests. */
const STRETCH = 1 << 20;

/** For how long, in milliseconds. */
const LENGTH = 50;

/** Lets so many milliseconds pass. */
export type Rest = (milliseconds: number) => Promise<void>;

/** How the page rests on the website. If nobody sees it, the browser may make a second of it. */
export const byTimer: Rest = (milliseconds) =>
  new Promise((goOn) => setTimeout(goOn, milliseconds));

/**
 * Lets the page rest now and then while it goes through many megabytes. WebKit clears away what
 * nobody needs any more beside everything else, and it does not keep up with a page that never
 * rests, however small the pieces are that it goes through. In the Mac app, a rest alone is not
 * enough, see `haveWebKitClearAway` in mac-shell.ts.
 */
export class Rests {
  private since = 0;

  constructor(private readonly rest: Rest) {}

  /** To be called whenever the page has gone through so much more. */
  async after(count: number): Promise<void> {
    this.since += count;
    if (this.since < STRETCH) return;
    this.since = 0;
    await this.rest(LENGTH);
  }
}
