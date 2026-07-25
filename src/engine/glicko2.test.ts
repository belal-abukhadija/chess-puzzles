import { describe, expect, test } from 'vitest';
import { DEFAULT_RATING, applyResult, decayDeviation, updateRating } from './glicko2.js';

describe('updateRating against Glickman’s published worked example', () => {
  /**
   * From "Example calculation" in Mark Glickman's Glicko-2 paper
   * (http://www.glicko.net/glicko/glicko2.pdf).
   *
   * Player: r=1500, RD=200, sigma=0.06, tau=0.5
   * Results: win vs (1400, 30), loss vs (1550, 100), loss vs (1700, 300)
   * Expected: r'=1464.06, RD'=151.52, sigma'=0.05999
   */
  const player = { rating: 1500, deviation: 200, volatility: 0.06 };
  const games = [
    { opponent: { rating: 1400, deviation: 30 }, score: 1 },
    { opponent: { rating: 1550, deviation: 100 }, score: 0 },
    { opponent: { rating: 1700, deviation: 300 }, score: 0 },
  ];
  /** The paper's system constant. Our own default differs; pin theirs here. */
  const PAPER_TAU = 0.5;

  /**
   * Tolerances are loose on the rating for a real reason, not to make the test
   * pass: the paper carries each step forward rounded to four decimals, so its
   * published numbers drift from a full-precision computation. Verified step by
   * step — every intermediate agrees to within the precision the paper prints
   * (phi' to 8e-7, sigma' to 6e-6), and recomputing r' from the paper's own
   * rounded mu' gives 1464.0578 against our 1464.0507. The residual is entirely
   * their rounding. A genuine formula error would miss by orders of magnitude
   * more than these tolerances allow.
   */
  test('reproduces the published rating', () => {
    expect(updateRating(player, games, PAPER_TAU).rating).toBeCloseTo(1464.06, 1);
  });

  test('reproduces the published deviation', () => {
    expect(updateRating(player, games, PAPER_TAU).deviation).toBeCloseTo(151.52, 2);
  });

  test('reproduces the published volatility', () => {
    expect(updateRating(player, games, PAPER_TAU).volatility).toBeCloseTo(0.05999, 4);
  });
});

describe('applyResult', () => {
  const established = { rating: 1500, deviation: 50, volatility: 0.06 };
  const puzzle = { rating: 1500, deviation: 50 };

  test('solving raises the rating', () => {
    expect(applyResult(established, puzzle, 1).rating).toBeGreaterThan(1500);
  });

  test('failing lowers the rating', () => {
    expect(applyResult(established, puzzle, 0).rating).toBeLessThan(1500);
  });

  test('beating a much harder puzzle gains more than beating an equal one', () => {
    const vsEqual = applyResult(established, { rating: 1500, deviation: 50 }, 1).rating - 1500;
    const vsHarder = applyResult(established, { rating: 2000, deviation: 50 }, 1).rating - 1500;

    expect(vsHarder).toBeGreaterThan(vsEqual);
  });

  test('an uncertain player moves further than a settled one', () => {
    const newcomer = applyResult(DEFAULT_RATING, puzzle, 1).rating - DEFAULT_RATING.rating;
    const veteran = applyResult(established, puzzle, 1).rating - established.rating;

    expect(newcomer).toBeGreaterThan(veteran);
  });

  test('playing reduces uncertainty', () => {
    expect(applyResult(DEFAULT_RATING, puzzle, 1).deviation).toBeLessThan(DEFAULT_RATING.deviation);
  });
});

describe('decayDeviation', () => {
  const settled = { rating: 1700, deviation: 60, volatility: 0.06 };

  test('leaves the rating itself untouched', () => {
    expect(decayDeviation(settled, 10).rating).toBe(1700);
  });

  test('grows uncertainty the longer someone is away', () => {
    const short = decayDeviation(settled, 1).deviation;
    const long = decayDeviation(settled, 20).deviation;

    expect(short).toBeGreaterThan(settled.deviation);
    expect(long).toBeGreaterThan(short);
  });

  test('never exceeds the deviation of a brand new player', () => {
    expect(decayDeviation(settled, 100_000).deviation).toBeLessThanOrEqual(
      DEFAULT_RATING.deviation,
    );
  });

  test('no elapsed time is a no-op', () => {
    expect(decayDeviation(settled, 0).deviation).toBeCloseTo(settled.deviation, 9);
  });
});
