import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { normalizePuzzle } from '../../src/engine/puzzle.js';
import type { Puzzle } from '../../src/engine/types.js';
import type { Manifest, PuzzleRecord } from '../../src/data/types.js';
import { BoardDriver } from './board.js';

/**
 * Read the shipped data straight off disk so the test knows the solution to the
 * puzzle the app will load. `?p=<index>` pins which one that is.
 */
async function puzzleAt(index: number): Promise<Puzzle> {
  const manifest = JSON.parse(await readFile('public/data/manifest.json', 'utf8')) as Manifest;
  const chunkIndex = Math.floor(index / manifest.chunkSize);
  const chunk = JSON.parse(
    await readFile(`public/data/chunks/c${chunkIndex}.json`, 'utf8'),
  ) as PuzzleRecord[];

  const record = chunk[index % manifest.chunkSize];
  if (!record) throw new Error(`no puzzle at ${index}`);

  const [id, fen, moves, rating, ratingDeviation, popularity, nbPlays, themes, openings] = record;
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
    openingTags: openings.map((o) => manifest.openings[o] ?? ''),
  });
  if (normalized.isErr) throw normalized.error;
  return normalized.value;
}

/** Solver moves are the even indices of the solution line. */
const solverMoves = (puzzle: Puzzle) => puzzle.solution.filter((_, i) => i % 2 === 0);

const FIXED_INDEX = 400;

test('solving the recorded line completes the puzzle', async ({ page }) => {
  const puzzle = await puzzleAt(FIXED_INDEX);

  await page.goto(`/?p=${FIXED_INDEX}`);
  // The setup move animates in before input is accepted.
  await expect(page.getByTestId('status')).toHaveAttribute('data-phase', 'awaiting');

  const board = new BoardDriver(page, puzzle.solverColor);
  for (const move of solverMoves(puzzle)) {
    await board.play(move);
  }

  await expect(page.getByTestId('status')).toHaveAttribute('data-phase', 'solved');
  await expect(page.getByTestId('status')).toContainText('Solved');
});

test('a wrong move is rejected and the puzzle stays playable', async ({ page }) => {
  const puzzle = await puzzleAt(FIXED_INDEX);
  const correct = solverMoves(puzzle)[0]!;

  await page.goto(`/?p=${FIXED_INDEX}`);
  await expect(page.getByTestId('status')).toHaveAttribute('data-phase', 'awaiting');

  // Send the correct piece somewhere it is not supposed to go: reuse the
  // origin square as the destination's rank-mate so the move stays on-board.
  const decoy = `${correct.slice(0, 2)}${correct[2]}${correct[1] === '1' ? '2' : '1'}`;
  await new BoardDriver(page, puzzle.solverColor).play(decoy);

  // Either the move was illegal (chessground refuses it outright) or our
  // validator rejected it. In both cases the puzzle must remain unsolved.
  await expect(page.getByTestId('status')).not.toHaveAttribute('data-phase', 'solved');

  // And the real solution must still work afterwards.
  const board = new BoardDriver(page, puzzle.solverColor);
  for (const move of solverMoves(puzzle)) {
    await board.play(move);
  }
  await expect(page.getByTestId('status')).toHaveAttribute('data-phase', 'solved');
});
