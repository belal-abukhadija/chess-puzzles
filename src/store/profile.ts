import { DEFAULT_RATING, applyResult, decayDeviation } from '@/engine/glicko2';
import type { Rating } from '@/engine/glicko2';

/**
 * The player's rating, kept on this device.
 *
 * There are no accounts, so this is the whole record. It lives in localStorage
 * for now behind a typed module; moving it to IndexedDB alongside solve history
 * later touches this file only.
 */

const STORAGE_KEY = 'zugzwang.profile';

export interface Profile {
  rating: Rating;
  solved: number;
  failed: number;
  /** Epoch ms of the last attempt, used to decay rating deviation. */
  lastPlayed: number;
}

export const DEFAULT_PROFILE: Profile = {
  rating: DEFAULT_RATING,
  solved: 0,
  failed: 0,
  lastPlayed: 0,
};

/** A Glicko-2 rating period. Two weeks idle counts as one period of decay. */
const PERIOD_MS = 14 * 24 * 60 * 60 * 1000;

function isRating(value: unknown): value is Rating {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r['rating'] === 'number' &&
    typeof r['deviation'] === 'number' &&
    typeof r['volatility'] === 'number' &&
    Number.isFinite(r['rating'])
  );
}

export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const stored = JSON.parse(raw) as Partial<Profile>;
    if (!isRating(stored.rating)) return DEFAULT_PROFILE;

    const profile: Profile = {
      rating: stored.rating,
      solved: typeof stored.solved === 'number' ? stored.solved : 0,
      failed: typeof stored.failed === 'number' ? stored.failed : 0,
      lastPlayed: typeof stored.lastPlayed === 'number' ? stored.lastPlayed : 0,
    };

    // Time away makes the rating less certain, so a returning player's first
    // results move them further. This is the decay Glicko-2 expects between
    // rating periods.
    if (profile.lastPlayed > 0) {
      const elapsed = (Date.now() - profile.lastPlayed) / PERIOD_MS;
      if (elapsed > 0) profile.rating = decayDeviation(profile.rating, elapsed);
    }
    return profile;
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveProfile(profile: Profile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Storage unavailable: rating simply will not persist. Solving still works.
  }
}

export interface AttemptOutcome {
  profile: Profile;
  /** Rating points gained or lost, rounded for display. */
  delta: number;
}

/**
 * Most a single attempt may move the rating.
 *
 * Glicko-2 assumes a rating period contains several games. Applied to one
 * attempt by a player at the maximum deviation, it produces correct but absurd
 * swings — a new player who fails one 400-rated puzzle drops over 600 points.
 * Capping the change keeps the rating believable while still converging fast:
 * ten attempts can still move someone a thousand points.
 */
export const MAX_RATING_CHANGE = 100;

/**
 * Record one attempt.
 *
 * `won` is "solved without a mistake, a hint, or revealing the solution" —
 * anything less is a loss against the puzzle, which is what keeps the rating
 * honest.
 */
export function recordAttempt(
  profile: Profile,
  puzzle: { rating: number; ratingDeviation: number },
  won: boolean,
): AttemptOutcome {
  const before = profile.rating.rating;
  const updated = applyResult(
    profile.rating,
    { rating: puzzle.rating, deviation: puzzle.ratingDeviation },
    won ? 1 : 0,
  );

  // Clamp the rating movement, but keep the deviation and volatility the model
  // produced — the system's confidence should still improve at full speed even
  // when the visible rating is held back.
  const raw = updated.rating - before;
  const capped = Math.max(-MAX_RATING_CHANGE, Math.min(MAX_RATING_CHANGE, raw));
  const rating = { ...updated, rating: before + capped };

  return {
    profile: {
      rating,
      solved: profile.solved + (won ? 1 : 0),
      failed: profile.failed + (won ? 0 : 1),
      lastPlayed: Date.now(),
    },
    delta: Math.round(rating.rating) - Math.round(before),
  };
}
