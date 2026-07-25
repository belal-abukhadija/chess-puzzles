import { describe, expect, test } from 'vitest';
import { checkMove } from './validate.js';

/**
 * Rules mirrored from lila's `ui/puzzle/src/moveTest.ts`:
 *
 *   1. A move that delivers checkmate wins the puzzle immediately, whatever the
 *      recorded solution says. Checked *first*.
 *   2. Otherwise the move must equal the solution move, with one exception:
 *      castling may be written king-takes-rook (`e1h1`) where the solution uses
 *      king-two-squares (`e1g1`).
 *   3. Anything else fails.
 */

/**
 * White mates on the back rank with either rook. Verified exhaustively: the
 * only two mating moves in this position are `a1a8` and `b1b8`.
 */
const TWO_MATES = '6k1/5ppp/8/8/8/8/8/RR4K1 w - - 0 1';

/** White to move, kingside castling available, nothing forcing. */
const CAN_CASTLE = '4k3/8/8/8/8/8/8/4K2R w K - 0 1';

/** White pawn on a7 can promote to any of the four pieces. */
const PROMOTION = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1';

describe('checkMove', () => {
  test('accepts the recorded solution move', () => {
    expect(checkMove(CAN_CASTLE, 'e1e2', 'e1e2')).toEqual({ kind: 'expected' });
  });

  test('rejects a move that is neither the solution nor mate', () => {
    expect(checkMove(CAN_CASTLE, 'e1e2', 'e1d2')).toEqual({ kind: 'wrong' });
  });

  test('accepts a different move when it delivers checkmate', () => {
    // The solution records Ra8#, but Rb8# mates just as well.
    expect(checkMove(TWO_MATES, 'a1a8', 'b1b8')).toEqual({ kind: 'mate' });
  });

  test('reports mate even when the mating move IS the recorded move', () => {
    expect(checkMove(TWO_MATES, 'a1a8', 'a1a8')).toEqual({ kind: 'mate' });
  });

  test('rejects a non-mating move in a position that has a mate', () => {
    expect(checkMove(TWO_MATES, 'a1a8', 'a1a7')).toEqual({ kind: 'wrong' });
  });

  test('accepts king-takes-rook castling when the solution uses king-two-squares', () => {
    expect(checkMove(CAN_CASTLE, 'e1g1', 'e1h1')).toEqual({ kind: 'expected' });
  });

  test('does not treat an ordinary rook move as alternative castling', () => {
    // h1g1 is a legal rook move but it is not castling and not the solution.
    expect(checkMove(CAN_CASTLE, 'e1g1', 'h1g1')).toEqual({ kind: 'wrong' });
  });

  test('distinguishes underpromotion from queen promotion', () => {
    expect(checkMove(PROMOTION, 'a7a8n', 'a7a8n')).toEqual({ kind: 'expected' });
    expect(checkMove(PROMOTION, 'a7a8n', 'a7a8q')).toEqual({ kind: 'wrong' });
  });

  test('rejects an illegal move outright', () => {
    expect(checkMove(CAN_CASTLE, 'e1e2', 'e1e5')).toEqual({ kind: 'wrong' });
  });

  test('rejects unparseable input rather than throwing', () => {
    expect(checkMove(CAN_CASTLE, 'e1e2', 'garbage')).toEqual({ kind: 'wrong' });
  });
});
