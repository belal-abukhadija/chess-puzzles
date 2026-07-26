import { describe, expect, test } from 'vitest';
import { DEFAULT_PROFILE, MAX_RATING_CHANGE, recordAttempt } from './profile';

/**
 * Glicko-2 is correct but brutal at the extremes: a brand-new player carries
 * the maximum rating deviation, so losing once to a very easy puzzle moves them
 * by hundreds of points. Mathematically sound, unusable in a trainer — a first
 * attempt should not drop someone from 1500 to 839.
 */
describe('recordAttempt', () => {
  const easyPuzzle = { rating: 399, ratingDeviation: 75 };
  const hardPuzzle = { rating: 2400, ratingDeviation: 75 };

  test('a single attempt never moves the rating more than the cap', () => {
    const lost = recordAttempt(DEFAULT_PROFILE, easyPuzzle, false);

    expect(Math.abs(lost.delta)).toBeLessThanOrEqual(MAX_RATING_CHANGE);
  });

  test('the capped delta matches the rating actually stored', () => {
    const lost = recordAttempt(DEFAULT_PROFILE, easyPuzzle, false);

    const before = Math.round(DEFAULT_PROFILE.rating.rating);
    const after = Math.round(lost.profile.rating.rating);
    expect(after - before).toBe(lost.delta);
  });

  test('gains are capped too', () => {
    const won = recordAttempt(DEFAULT_PROFILE, hardPuzzle, true);

    expect(won.delta).toBeGreaterThan(0);
    expect(won.delta).toBeLessThanOrEqual(MAX_RATING_CHANGE);
  });

  test('ordinary results are left alone by the cap', () => {
    // A settled player against a puzzle at their own level moves a little.
    const settled = {
      ...DEFAULT_PROFILE,
      rating: { rating: 1500, deviation: 60, volatility: 0.06 },
    };
    const won = recordAttempt(settled, { rating: 1500, ratingDeviation: 60 }, true);

    expect(won.delta).toBeGreaterThan(0);
    expect(won.delta).toBeLessThan(MAX_RATING_CHANGE);
  });

  test('solving still raises the rating and failing still lowers it', () => {
    expect(recordAttempt(DEFAULT_PROFILE, hardPuzzle, true).delta).toBeGreaterThan(0);
    expect(recordAttempt(DEFAULT_PROFILE, easyPuzzle, false).delta).toBeLessThan(0);
  });

  test('counts solved and failed separately', () => {
    const won = recordAttempt(DEFAULT_PROFILE, hardPuzzle, true).profile;
    expect(won.solved).toBe(1);
    expect(won.failed).toBe(0);

    const lost = recordAttempt(won, easyPuzzle, false).profile;
    expect(lost.solved).toBe(1);
    expect(lost.failed).toBe(1);
  });

  test('uncertainty still falls after playing, even when the change is capped', () => {
    const lost = recordAttempt(DEFAULT_PROFILE, easyPuzzle, false);

    expect(lost.profile.rating.deviation).toBeLessThan(DEFAULT_PROFILE.rating.deviation);
  });
});
