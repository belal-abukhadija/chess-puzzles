import type { Color } from 'chessops';

/** A UCI move string, e.g. `g1f3`, `e7e8q`, `e1h1` (castling). */
export type Uci = string;

/**
 * A puzzle exactly as it appears in the Lichess CSV export.
 *
 * Beware `fen`: it is the position *before* `moves[0]`, and `moves[0]` is the
 * opponent's move. See {@link Puzzle} for the playable form.
 */
export interface RawPuzzle {
  id: string;
  fen: string;
  moves: Uci[];
  rating: number;
  ratingDeviation: number;
  popularity: number;
  nbPlays: number;
  themes: string[];
  gameUrl: string;
  openingTags: string[];
}

/**
 * A puzzle in playable form.
 *
 * Rendering order is: show `setupFen`, animate `setupMove`, then hand control to
 * the solver, who is playing `solverColor` and faces `startFen`.
 */
export interface Puzzle {
  id: string;
  /** Position shown before the intro animation. Identical to {@link RawPuzzle.fen}. */
  setupFen: string;
  /** The opponent move animated in to create the puzzle position. */
  setupMove: Uci;
  /** The position the solver actually has to solve. */
  startFen: string;
  /**
   * The solution line from `startFen` onwards. Even indices are the solver's
   * moves, odd indices are the opponent's forced replies.
   */
  solution: Uci[];
  solverColor: Color;
  rating: number;
  ratingDeviation: number;
  themes: string[];
  openingTags: string[];
  gameUrl: string;
}

export class PuzzleError extends Error {
  constructor(
    readonly reason: PuzzleErrorReason,
    readonly puzzleId: string,
    detail?: string,
  ) {
    super(detail ? `${reason} (${puzzleId}): ${detail}` : `${reason} (${puzzleId})`);
    this.name = 'PuzzleError';
  }
}

export const PuzzleErrorReason = {
  /** The FEN could not be parsed, or describes an illegal position. */
  BadFen: 'ERR_BAD_FEN',
  /** A move in the line was not valid UCI. */
  BadUci: 'ERR_BAD_UCI',
  /** A move in the line was not legal in the position it was played from. */
  IllegalMove: 'ERR_ILLEGAL_MOVE',
  /** Fewer than two moves: there is a setup move but no solution. */
  TooShort: 'ERR_TOO_SHORT',
} as const;

export type PuzzleErrorReason = (typeof PuzzleErrorReason)[keyof typeof PuzzleErrorReason];
