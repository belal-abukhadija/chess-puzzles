import type { Page } from '@playwright/test';
import type { Color } from 'chessops';
import type { Uci } from '../../src/engine/types.js';

/**
 * Drive the board the way a person does: real drags between real squares.
 *
 * Chessground draws squares as absolutely positioned elements rather than a
 * grid of addressable nodes, so a test cannot select "e4". Instead we measure
 * the board once and convert algebraic squares into coordinates, which also
 * means the test exercises the same hit-testing a user relies on.
 */
export class BoardDriver {
  constructor(
    private readonly page: Page,
    private readonly orientation: Color,
  ) {}

  private async geometry() {
    const box = await this.page.locator('cg-board').boundingBox();
    if (!box) throw new Error('board not visible');
    return { ...box, square: box.width / 8 };
  }

  /** Centre of a square such as `e4`, honouring board orientation. */
  private centre(square: string, geo: { x: number; y: number; square: number }) {
    const file = square.charCodeAt(0) - 'a'.charCodeAt(0);
    const rank = Number(square[1]) - 1;
    const column = this.orientation === 'white' ? file : 7 - file;
    const row = this.orientation === 'white' ? 7 - rank : rank;
    return {
      x: geo.x + column * geo.square + geo.square / 2,
      y: geo.y + row * geo.square + geo.square / 2,
    };
  }

  /**
   * Wait until the board will accept input.
   *
   * After a correct move the opponent's reply animates in and the board is
   * deliberately locked. Playing into that window is what a fast human would
   * also fail to do, so the driver waits rather than working around it.
   */
  async ready(): Promise<void> {
    await this.page.locator('[data-testid="status"][data-phase="awaiting"]').waitFor();
  }

  /** Play a UCI move by dragging. Promotion opens the picker, so choose there. */
  async play(uci: Uci): Promise<void> {
    await this.ready();
    const geo = await this.geometry();
    const from = this.centre(uci.slice(0, 2), geo);
    const to = this.centre(uci.slice(2, 4), geo);

    await this.page.mouse.move(from.x, from.y);
    await this.page.mouse.down();
    // Two steps so chessground registers a drag rather than a click.
    await this.page.mouse.move(to.x, to.y, { steps: 8 });
    await this.page.mouse.up();

    const promotion = uci[4];
    if (promotion) {
      const role = { q: 'queen', n: 'knight', r: 'rook', b: 'bishop' }[promotion];
      await this.page.locator(`.promotion__choice:has(piece.${role})`).click();
    }
  }
}
