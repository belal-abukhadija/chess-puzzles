import { applyUci } from './position.js';
import { toSanLine } from './notation.js';
import type { Uci } from './types.js';

/**
 * A replayable record of a solve, used to step back through what happened.
 *
 * Index 0 is the starting position and index N is the position after N moves,
 * so an index reads naturally as "how many moves in".
 */
export interface History {
  /** Number of positions: one per move, plus the start. */
  readonly length: number;
  /** Index of the most recent position. */
  readonly lastIndex: number;
  /** The line in algebraic notation, one entry per move. */
  readonly san: readonly string[];
  /** Position after `index` moves. Out-of-range indices are clamped. */
  fenAt(index: number): string;
  /** The move that produced the position at `index`, or undefined at the start. */
  moveAt(index: number): Uci | undefined;
  /** True when `index` is the latest position rather than a review of an earlier one. */
  isLive(index: number): boolean;
}

/**
 * Derive the history from the moves already played.
 *
 * Nothing extra is recorded during a solve: positions are recomputed by
 * replaying the line, so the history cannot drift from what actually happened.
 * Puzzle lines are a handful of moves, so replaying is far cheaper than
 * maintaining a parallel copy of the board.
 *
 * A move that will not play truncates the history rather than throwing. The
 * solve state machine has already validated everything it recorded, so this
 * only guards against a caller passing an unvalidated line.
 */
export function buildHistory(startFen: string, line: readonly Uci[]): History {
  const fens: string[] = [startFen];
  const moves: Uci[] = [];

  let current = startFen;
  for (const uci of line) {
    const next = applyUci(current, uci);
    if (next === undefined) break;
    current = next;
    fens.push(next);
    moves.push(uci);
  }

  const lastIndex = fens.length - 1;
  const clamp = (index: number) => Math.min(Math.max(index, 0), lastIndex);

  return {
    length: fens.length,
    lastIndex,
    san: toSanLine(startFen, moves),
    fenAt: (index) => fens[clamp(index)]!,
    moveAt: (index) => (index <= 0 ? undefined : moves[clamp(index) - 1]),
    isLive: (index) => clamp(index) === lastIndex,
  };
}
