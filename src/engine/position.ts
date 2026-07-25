import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import type { Uci } from './types.js';

/** Parse a FEN into a validated position, or `undefined` if it is not legal. */
export function positionFromFen(fen: string): Chess | undefined {
  const setup = parseFen(fen);
  if (setup.isErr) return undefined;
  const position = Chess.fromSetup(setup.value);
  return position.isErr ? undefined : position.value;
}

/**
 * Play `uci` on `pos` (mutating it), returning false if the move is not legal.
 *
 * Always routes through `normalizeMove`, which is what makes both castling
 * encodings (`e1g1` and `e1h1`) work.
 */
export function playUciOn(pos: Chess, uci: Uci): boolean {
  const parsed = parseUci(uci);
  if (!parsed) return false;
  const move = normalizeMove(pos, parsed);
  if (!pos.isLegal(move)) return false;
  pos.play(move);
  return true;
}

/** Apply a UCI move to a FEN, returning the resulting FEN, or `undefined`. */
export function applyUci(fen: string, uci: Uci): string | undefined {
  const pos = positionFromFen(fen);
  if (!pos) return undefined;
  return playUciOn(pos, uci) ? makeFen(pos.toSetup()) : undefined;
}
