import { describe, expect, test } from 'vitest';
import { buildHistory } from './history.js';

/**
 * Rewind is the "look at what just happened" feature. The history is derived
 * entirely from the moves already played — no extra state is recorded during a
 * solve — so it can never disagree with what actually happened on the board.
 */

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('buildHistory', () => {
  test('a line with no moves is just the starting position', () => {
    const history = buildHistory(START, []);

    expect(history.length).toBe(1);
    expect(history.fenAt(0)).toBe(START);
    expect(history.lastIndex).toBe(0);
  });

  test('has one position per ply plus the start', () => {
    const history = buildHistory(START, ['g1f3', 'g8f6', 'b1c3']);

    // start + 3 moves
    expect(history.length).toBe(4);
    expect(history.lastIndex).toBe(3);
  });

  test('the position at index 0 is always the start', () => {
    const history = buildHistory(START, ['g1f3', 'g8f6']);

    expect(history.fenAt(0)).toBe(START);
  });

  test('each index shows the position after that many moves', () => {
    const history = buildHistory(START, ['g1f3', 'g8f6']);

    // After 1. Nf3 it is black to move.
    expect(history.fenAt(1)).toContain(' b ');
    // After 1... Nf6 it is white to move again.
    expect(history.fenAt(2)).toContain(' w ');
  });

  test('exposes the move that led to each position', () => {
    const history = buildHistory(START, ['g1f3', 'g8f6']);

    expect(history.moveAt(0)).toBeUndefined();
    expect(history.moveAt(1)).toBe('g1f3');
    expect(history.moveAt(2)).toBe('g8f6');
  });

  test('renders the line in readable notation', () => {
    const history = buildHistory(START, ['g1f3', 'g8f6']);

    expect(history.san).toEqual(['Nf3', 'Nf6']);
  });

  test('clamps out-of-range indices instead of throwing', () => {
    const history = buildHistory(START, ['g1f3']);

    expect(history.fenAt(-5)).toBe(history.fenAt(0));
    expect(history.fenAt(99)).toBe(history.fenAt(history.lastIndex));
  });

  test('reports whether an index is the live position', () => {
    const history = buildHistory(START, ['g1f3', 'g8f6']);

    expect(history.isLive(2)).toBe(true);
    expect(history.isLive(1)).toBe(false);
    expect(history.isLive(0)).toBe(false);
  });

  test('stops cleanly if a move in the line will not play', () => {
    // The second move is illegal; the history keeps what it could replay.
    const history = buildHistory(START, ['g1f3', 'e4e5']);

    expect(history.length).toBe(2);
    expect(history.san).toEqual(['Nf3']);
  });
});
