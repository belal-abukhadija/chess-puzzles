/**
 * Choosing which puzzle to serve next.
 *
 * Pure and randomness-injected so selection is reproducible in tests and the
 * arcade modes can drive it from a seeded generator.
 */

export type Difficulty = 'easiest' | 'easier' | 'normal' | 'harder' | 'hardest';

/** How far the target shifts from the player's own rating. Matches Lichess. */
export const DIFFICULTY_OFFSETS: Readonly<Record<Difficulty, number>> = {
  easiest: -600,
  easier: -300,
  normal: 0,
  harder: 300,
  hardest: 600,
};

/**
 * Half-width of the window we draw from. Wide enough that a session feels
 * varied, narrow enough that puzzles stay near the right level.
 */
const BAND_HALF_WIDTH = 60;

/** The dataset's rating extremes; asking outside them returns nothing. */
const RATING_FLOOR = 400;
const RATING_CEILING = 3000;

export interface RatingBand {
  readonly min: number;
  readonly max: number;
}

export interface Candidate {
  readonly id: string;
  readonly rating: number;
}

export interface SelectOptions {
  readonly targetRating: number;
  /** Puzzle ids the player has already solved. */
  readonly exclude: ReadonlySet<string>;
  /** Injected for determinism. Must return a value in [0, 1). */
  readonly random: () => number;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** The rating window to draw the next puzzle from. */
export function targetBand(playerRating: number, difficulty: Difficulty): RatingBand {
  const centre = playerRating + DIFFICULTY_OFFSETS[difficulty];
  return {
    min: clamp(centre - BAND_HALF_WIDTH, RATING_FLOOR, RATING_CEILING),
    max: clamp(centre + BAND_HALF_WIDTH, RATING_FLOOR, RATING_CEILING),
  };
}

/**
 * Pick the next puzzle.
 *
 * Prefers puzzles inside the target band, chosen uniformly so a session does
 * not keep serving the single closest rating. If the band is empty — a rare
 * shard gap, or a heavily filtered custom set — it falls back to whichever
 * unsolved puzzle sits nearest the target rather than giving up.
 */
export function selectPuzzle<T extends Candidate>(
  candidates: readonly T[],
  options: SelectOptions,
): T | undefined {
  const { targetRating, exclude, random } = options;

  const available = candidates.filter((c) => !exclude.has(c.id));
  if (available.length === 0) return undefined;

  const inBand = available.filter((c) => Math.abs(c.rating - targetRating) <= BAND_HALF_WIDTH);
  if (inBand.length > 0) {
    const index = clamp(Math.floor(random() * inBand.length), 0, inBand.length - 1);
    return inBand[index];
  }

  return available.reduce((best, c) =>
    Math.abs(c.rating - targetRating) < Math.abs(best.rating - targetRating) ? c : best,
  );
}
