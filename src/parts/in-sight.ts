/**
 * With very large letters, not everything has room. Then the page goes to the reason why a move was
 * wrong as soon as it is there, and back when the player goes on. Whoever scrolls away meanwhile, such
 * as to see the board again, stays there, even if the reason becomes more exact.
 */
export class InSight {
  /** Where the page was when it has last shown a reason, and whether it went there. */
  #shown: { at: number; went: boolean } | undefined;

  /** Has to know about every change of the reason, once that is in its box, and of what is above it. */
  follow(box: HTMLElement, isThere: boolean): void {
    // Browsers may round where the page is a moment later.
    const stayed = !!this.#shown && Math.abs(this.#shown.at - scrollY) < 2;
    if (isThere) {
      const reason = box.textContent.trim();
      if (!reason || (this.#shown && !stayed)) return;
      const before = scrollY;
      box.scrollIntoView({ block: 'nearest' });
      this.#shown = { at: scrollY, went: this.#shown?.went || scrollY !== before };
    } else {
      if (this.#shown?.went && stayed) scrollTo(0, 0);
      this.#shown = undefined;
    }
  }
}
