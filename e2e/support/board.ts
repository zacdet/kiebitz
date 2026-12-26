import { expect, type Page } from '@playwright/test';

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

/** The board as a player meets it: squares are places on the screen, pieces are where they are drawn. */
export class ScreenBoard {
  /** The side the player sits on. The board does not tell; whoever flips it has to say so. */
  bottom: 'white' | 'black' = 'white';

  constructor(private readonly page: Page) {}

  /** Waits until the pieces have come to rest in this position (the first field of a FEN). */
  async shows(pieces: string): Promise<void> {
    await expect.poll(() => this.pieces()).toBe(pieces);
  }

  private pieces(): Promise<string> {
    return this.page.locator('cg-board').evaluate((board, flipped) => {
      const area = board.getBoundingClientRect();
      const squares = Array.from({ length: 8 }, () => Array<string>(8).fill('1'));
      for (const piece of board.querySelectorAll('piece')) {
        const box = piece.getBoundingClientRect();
        const file = ((box.x + box.width / 2 - area.x) / area.width) * 8 - 0.5;
        const rank = ((box.y + box.height / 2 - area.y) / area.height) * 8 - 0.5;
        const [column, row] = [Math.round(file), Math.round(rank)];
        const settled = Math.hypot(file - column, rank - row) < 0.05;
        if (!settled || !squares[row]?.[column]) return 'a piece is between squares';
        const role = [...piece.classList].find((name) => name !== 'white' && name !== 'black')!;
        const letter = role === 'knight' ? 'n' : role[0]!;
        squares[flipped ? 7 - row : row]![flipped ? 7 - column : column] = piece.classList.contains(
          'white',
        )
          ? letter.toUpperCase()
          : letter;
      }
      return squares
        .map((row) => row.join('').replace(/1+/g, (empty) => String(empty.length)))
        .join('/');
    }, this.bottom === 'black');
  }
}
