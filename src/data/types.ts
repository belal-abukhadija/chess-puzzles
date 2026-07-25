/** Shapes written by `scripts/build-puzzles.ts`. Keep the two in step. */

export interface RatingBucket {
  /** Lowest rating in this bucket. */
  readonly min: number;
  /** Global index of the first puzzle in it. */
  readonly start: number;
  readonly count: number;
}

export interface Manifest {
  readonly version: string;
  readonly generated: string;
  readonly source: string;
  readonly license: string;
  readonly count: number;
  readonly chunkSize: number;
  readonly chunks: number;
  /** Theme names; a record's theme numbers index into this. */
  readonly themes: readonly string[];
  readonly openings: readonly string[];
  readonly buckets: readonly RatingBucket[];
  readonly themeCounts: Readonly<Record<string, number>>;
  readonly openingCounts: Readonly<Record<string, number>>;
}

/**
 * One puzzle, stored positionally to keep chunks small.
 *
 * `moves` is the complete list including the opponent's setup move, exactly as
 * Lichess ships it, because the client derives the playable position with the
 * same `normalizePuzzle` the build pipeline validated with.
 */
export type PuzzleRecord = readonly [
  id: string,
  fen: string,
  moves: string,
  rating: number,
  ratingDeviation: number,
  popularity: number,
  nbPlays: number,
  themes: readonly number[],
  openings: readonly number[],
];
