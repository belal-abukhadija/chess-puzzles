import { normalizeMove } from 'chessops/chess';
import { makeSanAndPlay } from 'chessops/san';
import { parseUci } from 'chessops/util';
import { positionFromFen } from './position.js';
import type { Uci } from './types.js';

/**
 * Render a line of UCI moves as standard algebraic notation.
 *
 * The move list is for a human to read, so it must say `Nf3+` rather than
 * `g1f3`. chessops owns the hard parts — disambiguation, castling symbols,
 * check and mate suffixes — because getting those subtly wrong is worse than
 * showing raw UCI.
 *
 * Stops at the first move that will not play. Callers get whatever was legal,
 * which keeps a display bug from taking down the whole panel.
 */
export function toSanLine(startFen: string, ucis: readonly Uci[]): string[] {
  const pos = positionFromFen(startFen);
  if (!pos) return [];

  const line: string[] = [];
  for (const uci of ucis) {
    const parsed = parseUci(uci);
    if (!parsed) break;

    // Handles both castling encodings, so `e1h1` and `e1g1` both become O-O.
    const move = normalizeMove(pos, parsed);
    if (!pos.isLegal(move)) break;

    // Writes the notation and applies the move in one step, which is what
    // makes disambiguation correct: it inspects the position before the move.
    line.push(makeSanAndPlay(pos, move));
  }
  return line;
}
