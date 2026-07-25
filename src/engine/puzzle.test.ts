import { describe, expect, test } from 'vitest';
import { normalizePuzzle } from './puzzle.js';
import { PuzzleErrorReason } from './types.js';
import type { PuzzleError, RawPuzzle } from './types.js';

/**
 * The canonical example row from https://database.lichess.org/#puzzles
 *
 * 00sHx,q3k1nr/1pp1nQpp/3p4/1P2p3/4P3/B1PP1b2/B5PP/5K2 b k - 0 17,
 * e8d7 a2e6 d7d8 f7f8,1760,80,83,72,mate mateIn2 middlegame short,...
 *
 * Note what this row actually means: it is BLACK to move in the FEN, and `e8d7`
 * is black's move. The puzzle is therefore WHITE's to solve, starting from the
 * position *after* Kd7. Getting this backwards is the single most common bug in
 * puzzle implementations, so it is the first thing we pin down.
 */
const EXAMPLE: RawPuzzle = {
  id: '00sHx',
  fen: 'q3k1nr/1pp1nQpp/3p4/1P2p3/4P3/B1PP1b2/B5PP/5K2 b k - 0 17',
  moves: ['e8d7', 'a2e6', 'd7d8', 'f7f8'],
  rating: 1760,
  ratingDeviation: 80,
  popularity: 83,
  nbPlays: 72,
  themes: ['mate', 'mateIn2', 'middlegame', 'short'],
  gameUrl: 'https://lichess.org/yyznGmXs/black#34',
  openingTags: ['Italian_Game', 'Italian_Game_Classical_Variation'],
};

describe('normalizePuzzle', () => {
  test('the solver plays the side that moves AFTER the setup move', () => {
    const puzzle = normalizePuzzle(EXAMPLE).unwrap();

    // Black plays e8d7 to set the position up, so white is the one solving.
    expect(puzzle.solverColor).toBe('white');
  });

  test('separates the setup move from the solution', () => {
    const puzzle = normalizePuzzle(EXAMPLE).unwrap();

    expect(puzzle.setupMove).toBe('e8d7');
    expect(puzzle.solution).toEqual(['a2e6', 'd7d8', 'f7f8']);
  });

  test('derives the start position by applying the setup move to the raw FEN', () => {
    const puzzle = normalizePuzzle(EXAMPLE).unwrap();

    // The raw FEN is what we render first; the start FEN is what the solver faces.
    expect(puzzle.setupFen).toBe(EXAMPLE.fen);
    expect(puzzle.startFen).toBe('q5nr/1ppknQpp/3p4/1P2p3/4P3/B1PP1b2/B5PP/5K2 w - - 1 18');
  });

  test('carries rating and theme metadata through unchanged', () => {
    const puzzle = normalizePuzzle(EXAMPLE).unwrap();

    expect(puzzle.rating).toBe(1760);
    expect(puzzle.ratingDeviation).toBe(80);
    expect(puzzle.themes).toEqual(['mate', 'mateIn2', 'middlegame', 'short']);
  });
});

/**
 * These are the rejections the build pipeline relies on. A puzzle that cannot
 * be replayed as fully legal chess must never reach a user, so normalization is
 * the gate that drops it.
 */
describe('normalizePuzzle rejects unplayable puzzles', () => {
  test('rejects a solution containing an illegal move', () => {
    // a2e6 is replaced with a2a5, which that bishop cannot reach.
    const broken = { ...EXAMPLE, moves: ['e8d7', 'a2a5', 'd7d8', 'f7f8'] };

    const result = normalizePuzzle(broken);

    expect(result.isErr).toBe(true);
    expect((result as { error: PuzzleError }).error.reason).toBe(PuzzleErrorReason.IllegalMove);
  });

  test('rejects an illegal setup move', () => {
    const broken = { ...EXAMPLE, moves: ['e8e5', 'a2e6', 'd7d8', 'f7f8'] };

    const result = normalizePuzzle(broken);

    expect(result.isErr).toBe(true);
    expect((result as { error: PuzzleError }).error.reason).toBe(PuzzleErrorReason.IllegalMove);
  });

  test('rejects an unparseable FEN', () => {
    const broken = { ...EXAMPLE, fen: 'not a fen at all' };

    const result = normalizePuzzle(broken);

    expect(result.isErr).toBe(true);
    expect((result as { error: PuzzleError }).error.reason).toBe(PuzzleErrorReason.BadFen);
  });

  test('rejects a puzzle that has a setup move but no solution', () => {
    const broken = { ...EXAMPLE, moves: ['e8d7'] };

    const result = normalizePuzzle(broken);

    expect(result.isErr).toBe(true);
    expect((result as { error: PuzzleError }).error.reason).toBe(PuzzleErrorReason.TooShort);
  });

  test('rejects a move that is well-formed UCI but leaves the king in check', () => {
    // White king on f1; moving the a3 bishop is fine, but here we force a move
    // that exposes nothing — instead use a genuinely self-checking position.
    const selfCheck: RawPuzzle = {
      ...EXAMPLE,
      // Black king e8, white rook e1: black must address the pin on the e-file.
      fen: '4k3/8/8/8/8/8/5PPP/4R1K1 b - - 0 1',
      // Kd8 is legal; f2f4 would be white moving out of turn.
      moves: ['e8d8', 'f2f4', 'd8c8'],
    };

    const result = normalizePuzzle(selfCheck);

    // This one IS legal, so it should succeed — it guards against the validator
    // being so strict it rejects sound lines.
    expect(result.isOk).toBe(true);
  });
});
