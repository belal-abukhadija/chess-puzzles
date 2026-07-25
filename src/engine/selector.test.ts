import { describe, expect, test } from 'vitest';
import { DIFFICULTY_OFFSETS, selectPuzzle, targetBand } from './selector.js';

/** A fixed sequence stands in for randomness so selection is reproducible. */
const rng = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length] ?? 0;
};

const candidate = (id: string, rating: number) => ({ id, rating });

describe('targetBand', () => {
  test('centres on the player rating at normal difficulty', () => {
    const band = targetBand(1500, 'normal');

    expect(band.min).toBeLessThan(1500);
    expect(band.max).toBeGreaterThan(1500);
  });

  test('shifts up for harder settings and down for easier ones', () => {
    expect(targetBand(1500, 'hardest').min).toBeGreaterThan(targetBand(1500, 'normal').min);
    expect(targetBand(1500, 'easiest').max).toBeLessThan(targetBand(1500, 'normal').max);
  });

  test('applies the documented offsets', () => {
    const normal = targetBand(1500, 'normal');
    const harder = targetBand(1500, 'harder');

    expect(harder.min - normal.min).toBe(DIFFICULTY_OFFSETS.harder);
  });

  test('never asks for a rating below the floor of the dataset', () => {
    expect(targetBand(500, 'easiest').min).toBeGreaterThanOrEqual(400);
  });
});

describe('selectPuzzle', () => {
  const pool = [
    candidate('a', 1000),
    candidate('b', 1480),
    candidate('c', 1510),
    candidate('d', 2400),
  ];

  test('picks a puzzle inside the target band', () => {
    const picked = selectPuzzle(pool, {
      targetRating: 1500,
      exclude: new Set(),
      random: rng(0),
    });

    expect(['b', 'c']).toContain(picked?.id);
  });

  test('never returns an already solved puzzle', () => {
    const picked = selectPuzzle(pool, {
      targetRating: 1500,
      exclude: new Set(['b', 'c']),
      random: rng(0),
    });

    expect(picked?.id).not.toBe('b');
    expect(picked?.id).not.toBe('c');
  });

  test('falls back to the nearest rating when the band is empty', () => {
    const picked = selectPuzzle([candidate('far', 2400), candidate('near', 1900)], {
      targetRating: 1500,
      exclude: new Set(),
      random: rng(0),
    });

    expect(picked?.id).toBe('near');
  });

  test('returns undefined when everything is excluded', () => {
    const picked = selectPuzzle(pool, {
      targetRating: 1500,
      exclude: new Set(['a', 'b', 'c', 'd']),
      random: rng(0),
    });

    expect(picked).toBeUndefined();
  });

  test('returns undefined for an empty pool', () => {
    expect(
      selectPuzzle([], { targetRating: 1500, exclude: new Set(), random: rng(0) }),
    ).toBeUndefined();
  });

  test('is reproducible for a given random sequence', () => {
    const opts = { targetRating: 1500, exclude: new Set<string>(), random: rng(0.99) };
    const first = selectPuzzle(pool, opts)?.id;
    const second = selectPuzzle(pool, {
      targetRating: 1500,
      exclude: new Set<string>(),
      random: rng(0.99),
    })?.id;

    expect(first).toBe(second);
  });

  test('spreads across the band rather than always returning the same puzzle', () => {
    const ids = new Set(
      [0, 0.9].map(
        (r) =>
          selectPuzzle(pool, { targetRating: 1500, exclude: new Set(), random: rng(r) })?.id,
      ),
    );

    expect(ids.size).toBe(2);
  });
});
