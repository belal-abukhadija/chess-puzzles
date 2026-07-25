import { Chess, castlingSide, normalizeMove } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import type { Uci } from './types.js';

/**
 * The verdict on a single move the solver played.
 *
 * `mate` is distinct from `expected` because it ends the puzzle immediately,
 * even if solution moves remain.
 */
export type MoveCheck = { kind: 'expected' } | { kind: 'mate' } | { kind: 'wrong' };

/**
 * Castling written as king-takes-rook, mapped to the king-two-squares form that
 * Lichess solutions use. Taken verbatim from lila's `moveTest.ts`.
 *
 * The mapping is deliberately one-directional: solutions always store the
 * two-square form, so we only ever need to translate the player's input.
 */
const ALT_CASTLES: Readonly<Record<string, string>> = {
  e1a1: 'e1c1',
  e1h1: 'e1g1',
  e8a8: 'e8c8',
  e8h8: 'e8g8',
};

/**
 * Decide whether `played` is an acceptable answer in position `fen`, where the
 * recorded solution move is `expected`.
 *
 * Mirrors lila's `ui/puzzle/src/moveTest.ts`, including the order of checks:
 * checkmate is tested *before* comparing against the solution, because a mate
 * wins the puzzle regardless of what the solution says.
 */
export function checkMove(fen: string, expected: Uci, played: Uci): MoveCheck {
  const setup = parseFen(fen);
  if (setup.isErr) return { kind: 'wrong' };
  const position = Chess.fromSetup(setup.value);
  if (position.isErr) return { kind: 'wrong' };
  const pos = position.value;

  const parsed = parseUci(played);
  if (!parsed) return { kind: 'wrong' };

  // Handles both castling encodings so we never string-match king moves by hand.
  const move = normalizeMove(pos, parsed);
  if (!pos.isLegal(move)) return { kind: 'wrong' };

  const isCastle = castlingSide(pos, move) !== undefined;

  const after = pos.clone();
  after.play(move);
  if (after.isCheckmate()) return { kind: 'mate' };

  if (played === expected) return { kind: 'expected' };
  if (isCastle && ALT_CASTLES[played] === expected) return { kind: 'expected' };

  return { kind: 'wrong' };
}
