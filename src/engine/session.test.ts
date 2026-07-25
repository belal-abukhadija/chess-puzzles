import { describe, expect, test } from 'vitest';
import { normalizePuzzle } from './puzzle.js';
import { playMove, startSolve } from './session.js';
import type { RawPuzzle } from './types.js';

/** Mate in 2: 1. Be6+ Kd8 2. Qf8#. Solver is white. */
const MATE_IN_2 = normalizePuzzle({
  id: '00sHx',
  fen: 'q3k1nr/1pp1nQpp/3p4/1P2p3/4P3/B1PP1b2/B5PP/5K2 b k - 0 17',
  moves: ['e8d7', 'a2e6', 'd7d8', 'f7f8'],
  rating: 1760,
  ratingDeviation: 80,
  popularity: 83,
  nbPlays: 72,
  themes: ['mate', 'mateIn2', 'middlegame', 'short'],
  gameUrl: 'https://lichess.org/yyznGmXs/black#34',
  openingTags: [],
} satisfies RawPuzzle).unwrap();

describe('startSolve', () => {
  test('begins at the start position awaiting the solver', () => {
    const state = startSolve(MATE_IN_2);

    expect(state.status).toBe('awaiting');
    expect(state.fen).toBe(MATE_IN_2.startFen);
    expect(state.index).toBe(0);
    expect(state.mistakes).toBe(0);
    expect(state.flawless).toBe(true);
  });
});

describe('playMove', () => {
  test('a correct move auto-plays the opponent reply and advances two plies', () => {
    const result = playMove(startSolve(MATE_IN_2), 'a2e6');

    expect(result.kind).toBe('correct');
    if (result.kind !== 'correct') throw new Error('unreachable');

    expect(result.reply).toBe('d7d8');
    expect(result.state.index).toBe(2);
    expect(result.state.status).toBe('awaiting');
    // The reply has been applied, so it is white to move again.
    expect(result.state.fen).toContain(' w ');
  });

  test('completing the line solves the puzzle', () => {
    const first = playMove(startSolve(MATE_IN_2), 'a2e6');
    if (first.kind !== 'correct') throw new Error('unreachable');

    const second = playMove(first.state, 'f7f8');

    expect(second.kind).toBe('solved');
    expect(second.state.status).toBe('solved');
    expect(second.state.flawless).toBe(true);
  });

  test('a wrong move is recorded but the solver may keep trying', () => {
    const result = playMove(startSolve(MATE_IN_2), 'a2b1');

    expect(result.kind).toBe('wrong');
    expect(result.state.status).toBe('awaiting');
    expect(result.state.mistakes).toBe(1);
    expect(result.state.flawless).toBe(false);
    // The board must not have moved.
    expect(result.state.fen).toBe(MATE_IN_2.startFen);
    expect(result.state.index).toBe(0);
  });

  test('a puzzle solved after a mistake is no longer flawless', () => {
    const missed = playMove(startSolve(MATE_IN_2), 'a2b1');
    const first = playMove(missed.state, 'a2e6');
    if (first.kind !== 'correct') throw new Error('unreachable');
    const second = playMove(first.state, 'f7f8');

    expect(second.kind).toBe('solved');
    expect(second.state.flawless).toBe(false);
    expect(second.state.mistakes).toBe(1);
  });

  test('records the moves actually played', () => {
    const first = playMove(startSolve(MATE_IN_2), 'a2e6');
    if (first.kind !== 'correct') throw new Error('unreachable');

    expect(first.state.line).toEqual(['a2e6', 'd7d8']);
  });

  test('solving is terminal — further moves change nothing', () => {
    const first = playMove(startSolve(MATE_IN_2), 'a2e6');
    if (first.kind !== 'correct') throw new Error('unreachable');
    const solved = playMove(first.state, 'f7f8');

    const after = playMove(solved.state, 'f8f7');

    expect(after.kind).toBe('solved');
    expect(after.state).toEqual(solved.state);
  });
});

/**
 * A short-circuit mate matters because the solver may find a faster mate than
 * the one recorded. Lichess awards the win immediately in that case.
 */
describe('playMove short-circuit mate', () => {
  /** White to move; both Ra8# and Rb8# mate. The solution records only Ra8#. */
  const TWO_MATES = normalizePuzzle({
    id: 'twoMates',
    // Setup move is black's ...Kg8; after it, white mates on the back rank.
    fen: '5k2/5ppp/8/8/8/8/8/RR4K1 b - - 0 1',
    moves: ['f8g8', 'a1a8'],
    rating: 1000,
    ratingDeviation: 100,
    popularity: 100,
    nbPlays: 1000,
    themes: ['mateIn1'],
    gameUrl: '',
    openingTags: [],
  } satisfies RawPuzzle).unwrap();

  test('an unrecorded mating move still solves the puzzle', () => {
    const result = playMove(startSolve(TWO_MATES), 'b1b8');

    expect(result.kind).toBe('solved');
    expect(result.state.flawless).toBe(true);
  });
});
