import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { normalizePuzzle } from '../../src/engine/puzzle.js';
import type { Puzzle } from '../../src/engine/types.js';
import type { Manifest, PuzzleRecord } from '../../src/data/types.js';
import { BoardDriver } from './board.js';

async function puzzleAt(index: number): Promise<Puzzle> {
  const manifest = JSON.parse(await readFile('public/data/manifest.json', 'utf8')) as Manifest;
  const chunk = JSON.parse(
    await readFile(`public/data/chunks/c${Math.floor(index / manifest.chunkSize)}.json`, 'utf8'),
  ) as PuzzleRecord[];
  const record = chunk[index % manifest.chunkSize];
  if (!record) throw new Error(`no puzzle at ${index}`);
  const [id, fen, moves, rating, ratingDeviation, popularity, nbPlays, themes] = record;
  const normalized = normalizePuzzle({
    id,
    fen,
    moves: moves.split(' '),
    rating,
    ratingDeviation,
    popularity,
    nbPlays,
    themes: themes.map((t) => manifest.themes[t] ?? ''),
    gameUrl: '',
    openingTags: [],
  });
  if (normalized.isErr) throw normalized.error;
  return normalized.value;
}

const solverMoves = (puzzle: Puzzle) => puzzle.solution.filter((_, i) => i % 2 === 0);

/** The board's current position, read from the dev-only chessground handle. */
const boardFen = (page: Page) =>
  page.evaluate(() => (window as unknown as { __board: { getFen(): string } }).__board.getFen());

/** A puzzle with a multi-move solution, so there is a line worth rewinding. */
const LONG_INDEX = 400;

test.describe('reviewing a solved puzzle', () => {
  test('stepping back shows the earlier position, and forward returns', async ({ page }) => {
    const puzzle = await puzzleAt(LONG_INDEX);
    await page.goto(`/?p=${LONG_INDEX}`);

    const board = new BoardDriver(page, puzzle.solverColor);
    for (const move of solverMoves(puzzle)) await board.play(move);
    await expect(page.getByTestId('status')).toHaveAttribute('data-phase', 'solved');

    const solvedFen = await boardFen(page);

    // Walk all the way back to the position the puzzle started from.
    await page.getByRole('button', { name: 'First move' }).click();
    const startFen = await boardFen(page);
    expect(startFen).not.toBe(solvedFen);
    // Chessground reports the board part only, so compare that much.
    expect(startFen).toBe(puzzle.startFen.split(' ')[0]);

    // And forward again to the end.
    await page.getByRole('button', { name: 'Latest move' }).click();
    expect(await boardFen(page)).toBe(solvedFen);
  });

  test('a single step back moves exactly one ply', async ({ page }) => {
    const puzzle = await puzzleAt(LONG_INDEX);
    await page.goto(`/?p=${LONG_INDEX}`);

    const board = new BoardDriver(page, puzzle.solverColor);
    for (const move of solverMoves(puzzle)) await board.play(move);
    await expect(page.getByTestId('status')).toHaveAttribute('data-phase', 'solved');

    const solvedFen = await boardFen(page);
    await page.getByRole('button', { name: 'Previous move' }).first().click();
    expect(await boardFen(page)).not.toBe(solvedFen);

    await page.getByRole('button', { name: 'Next move' }).first().click();
    expect(await boardFen(page)).toBe(solvedFen);
  });

  test('the move list shows notation, not raw coordinates', async ({ page }) => {
    const puzzle = await puzzleAt(LONG_INDEX);
    await page.goto(`/?p=${LONG_INDEX}`);

    const board = new BoardDriver(page, puzzle.solverColor);
    for (const move of solverMoves(puzzle)) await board.play(move);
    await expect(page.getByTestId('status')).toHaveAttribute('data-phase', 'solved');

    const moves = await page.locator('.moves__move').allTextContents();
    expect(moves.length).toBeGreaterThan(0);
    // `g1f3` style coordinates must never appear.
    for (const move of moves) expect(move).not.toMatch(/^[a-h][1-8][a-h][1-8]/);
  });

  test('the board is not playable while reviewing an earlier move', async ({ page }) => {
    const puzzle = await puzzleAt(LONG_INDEX);
    await page.goto(`/?p=${LONG_INDEX}`);

    const board = new BoardDriver(page, puzzle.solverColor);
    for (const move of solverMoves(puzzle)) await board.play(move);
    await page.getByRole('button', { name: 'First move' }).click();

    // Asserted by trying to move rather than by inspecting a class: the board
    // signals unplayability by withholding `movable.color`, not by setting
    // chessground's `viewOnly` (which permanently unbinds its input listener).
    const before = await boardFen(page);
    const first = solverMoves(puzzle)[0]!;
    const geo = (await page.locator('cg-board').boundingBox())!;
    const square = geo.width / 8;
    const at = (name: string) => {
      const file = name.charCodeAt(0) - 97;
      const rank = Number(name[1]) - 1;
      const col = puzzle.solverColor === 'white' ? file : 7 - file;
      const row = puzzle.solverColor === 'white' ? 7 - rank : rank;
      return { x: geo.x + col * square + square / 2, y: geo.y + row * square + square / 2 };
    };
    const from = at(first.slice(0, 2));
    const to = at(first.slice(2, 4));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await page.mouse.up();

    expect(await boardFen(page)).toBe(before);
  });
});

test.describe('help', () => {
  test('a hint highlights a square without solving the puzzle', async ({ page }) => {
    await page.goto(`/?p=${LONG_INDEX}`);
    await expect(page.getByTestId('status')).toHaveAttribute('data-phase', 'awaiting');

    await page.getByRole('button', { name: 'Hint', exact: true }).first().click();

    await expect(page.locator('cg-board square.hint').first()).toBeAttached();
    await expect(page.getByTestId('status')).toHaveAttribute('data-phase', 'awaiting');
  });

  test('showing the solution plays the line out and marks the puzzle failed', async ({ page }) => {
    await page.goto(`/?p=${LONG_INDEX}`);
    await expect(page.getByTestId('status')).toHaveAttribute('data-phase', 'awaiting');

    await page.getByRole('button', { name: 'Solution' }).first().click();

    await expect(page.getByTestId('status')).toHaveAttribute('data-phase', 'failed', {
      timeout: 15_000,
    });
    await expect(page.getByTestId('status')).toContainText('solution');
  });
});

test.describe('settings', () => {
  test('changing the piece set survives a reload', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: /Monogram/ }).click();

    await expect(page.locator('html')).toHaveAttribute('data-pieces', 'monogram');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-pieces', 'monogram');
  });

  test('changing the board theme repaints the squares', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Wood' }).click();

    await expect(page.locator('html')).toHaveAttribute('data-board', 'wood');
  });
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the primary action is reachable without scrolling', async ({ page }) => {
    await page.goto(`/?p=${LONG_INDEX}`);
    await expect(page.getByTestId('status')).toHaveAttribute('data-phase', 'awaiting');

    // This is the exact failure being fixed: controls used to sit below the
    // fold, so you could not see whether you were right without scrolling.
    const box = await page.getByTestId('primary').boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
    expect(box!.y).toBeGreaterThan(0);
  });

  test('the page does not scroll sideways', async ({ page }) => {
    await page.goto(`/?p=${LONG_INDEX}`);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('the board fits above the action bar', async ({ page }) => {
    await page.goto(`/?p=${LONG_INDEX}`);
    await expect(page.getByTestId('status')).toHaveAttribute('data-phase', 'awaiting');

    const board = await page.locator('.board__frame').boundingBox();
    const bar = await page.locator('.actionbar').boundingBox();
    expect(board).not.toBeNull();
    expect(bar).not.toBeNull();
    // The board must not be hidden behind the fixed bar.
    expect(board!.y + board!.height).toBeLessThanOrEqual(bar!.y + 1);
  });
});
