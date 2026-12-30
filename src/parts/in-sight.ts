/**
 * With very large letters, not everything has room. Then the page goes to the reason why a move was
 * wrong as soon as it is there, and back when the player goes on. Whoever scrolls away meanwhile, such
 * as to see the board again, stays there, even if the reason becomes more exact.
 */
export class InSight {
  /** The reason that the page has shown last, where the page was then, and whether it went there. */
  #shown: { reason: string; at: number; went: boolean } | undefined;

  /** Has to know about every change of the reason, once that is in its box. */
  follow(box: HTMLElement, isThere: boolean): void {
    const stayed = this.#shown?.at === scrollY;
    if (isThere) {
      const reason = box.textContent.trim();
      if (!reason || reason === this.#shown?.reason || (this.#shown && !stayed)) return;
      const before = scrollY;
      box.scrollIntoView({ block: 'nearest' });
      this.#shown = { reason, at: scrollY, went: this.#shown?.went || scrollY !== before };
    } else {
      if (this.#shown?.went && stayed) scrollTo(0, 0);
      this.#shown = undefined;
    }
  }
}
