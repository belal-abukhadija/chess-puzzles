import { applyUci } from './position.js';
import type { Puzzle, Uci } from './types.js';
import { checkMove } from './validate.js';

/**
 * A solve in progress. Immutable — every transition returns a new state, which
 * keeps the UI layer trivially undoable and easy to reason about.
 */
export interface SolveState {
  readonly puzzle: Puzzle;
  /** The position the solver is currently looking at. */
  readonly fen: string;
  /** Index into `puzzle.solution` of the next expected solver move. */
  readonly index: number;
  readonly status: 'awaiting' | 'solved';
  /** Moves actually played from `startFen`, solver and opponent interleaved. */
  readonly line: Uci[];
  readonly mistakes: number;
  /**
   * Solved with no wrong moves at all. This, not `status`, is what the rating
   * system counts as a win.
   */
  readonly flawless: boolean;
}

export type MoveResult =
  /** Correct, and the opponent has answered with `reply` (already applied). */
  | { kind: 'correct'; state: SolveState; reply: Uci }
  | { kind: 'solved'; state: SolveState }
  /** Rejected. The board does not move; the solver may try again. */
  | { kind: 'wrong'; state: SolveState };

export function startSolve(puzzle: Puzzle): SolveState {
  return {
    puzzle,
    fen: puzzle.startFen,
    index: 0,
    status: 'awaiting',
    line: [],
    mistakes: 0,
    flawless: true,
  };
}

function solvedAt(state: SolveState, fen: string, played: Uci): SolveState {
  return {
    ...state,
    fen,
    line: [...state.line, played],
    index: state.index + 1,
    status: 'solved',
  };
}

export function playMove(state: SolveState, played: Uci): MoveResult {
  if (state.status === 'solved') return { kind: 'solved', state };

  const expected = state.puzzle.solution[state.index];
  if (expected === undefined) {
    return { kind: 'solved', state: { ...state, status: 'solved' } };
  }

  const check = checkMove(state.fen, expected, played);
  if (check.kind === 'wrong') {
    return {
      kind: 'wrong',
      state: { ...state, mistakes: state.mistakes + 1, flawless: false },
    };
  }

  // checkMove already proved the move legal, so this cannot fail.
  const afterMove = applyUci(state.fen, played);
  if (afterMove === undefined) {
    return { kind: 'wrong', state: { ...state, mistakes: state.mistakes + 1, flawless: false } };
  }

  // A mate ends the puzzle even when solution moves remain.
  if (check.kind === 'mate') {
    return { kind: 'solved', state: solvedAt(state, afterMove, played) };
  }

  const reply = state.puzzle.solution[state.index + 1];
  if (reply === undefined) {
    return { kind: 'solved', state: solvedAt(state, afterMove, played) };
  }

  // The opponent's answer is forced and was verified legal at normalization.
  const afterReply = applyUci(afterMove, reply);
  if (afterReply === undefined) {
    return { kind: 'solved', state: solvedAt(state, afterMove, played) };
  }

  return {
    kind: 'correct',
    reply,
    state: {
      ...state,
      fen: afterReply,
      line: [...state.line, played, reply],
      index: state.index + 2,
      status: 'awaiting',
    },
  };
}
