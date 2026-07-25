import { Result } from '@badrap/result';
import { Chess, normalizeMove } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { parseUci } from 'chessops/util';
import { PuzzleError, PuzzleErrorReason } from './types.js';
import type { Puzzle, RawPuzzle, Uci } from './types.js';

/**
 * Play a UCI move on `pos`, mutating it, and fail loudly if the move is not
 * legal.
 *
 * `normalizeMove` is what lets both castling encodings (`e1g1` and `e1h1`)
 * work; never compare or apply castling moves by hand.
 */
function playUci(pos: Chess, uci: Uci, puzzleId: string): Result<undefined, PuzzleError> {
  const parsed = parseUci(uci);
  if (!parsed) {
    return Result.err(new PuzzleError(PuzzleErrorReason.BadUci, puzzleId, uci));
  }
  const move = normalizeMove(pos, parsed);
  if (!pos.isLegal(move)) {
    return Result.err(new PuzzleError(PuzzleErrorReason.IllegalMove, puzzleId, uci));
  }
  pos.play(move);
  return Result.ok(undefined);
}

/**
 * Turn a raw CSV row into a playable puzzle.
 *
 * The important transformation: `raw.fen` is the position one ply *before* the
 * puzzle, and `raw.moves[0]` is the opponent move that creates it. So the side
 * the user plays is whoever is to move *after* that setup move — which is the
 * opposite of what `raw.fen` says.
 */
export function normalizePuzzle(raw: RawPuzzle): Result<Puzzle, PuzzleError> {
  const [setupMove, ...solution] = raw.moves;
  if (setupMove === undefined || solution.length === 0) {
    return Result.err(
      new PuzzleError(PuzzleErrorReason.TooShort, raw.id, `${raw.moves.length} move(s)`),
    );
  }

  const setup = parseFen(raw.fen);
  if (setup.isErr) {
    return Result.err(new PuzzleError(PuzzleErrorReason.BadFen, raw.id, setup.error.message));
  }
  const position = Chess.fromSetup(setup.value);
  if (position.isErr) {
    return Result.err(new PuzzleError(PuzzleErrorReason.BadFen, raw.id, position.error.message));
  }
  const pos = position.value;

  const applied = playUci(pos, setupMove, raw.id);
  if (applied.isErr) return Result.err(applied.error);

  const startFen = makeFen(pos.toSetup());

  // Replay the whole solution on a throwaway copy. Any puzzle whose recorded
  // line is not legal chess from end to end is dropped rather than shipped.
  const replay = pos.clone();
  for (const uci of solution) {
    const step = playUci(replay, uci, raw.id);
    if (step.isErr) return Result.err(step.error);
  }

  return Result.ok({
    id: raw.id,
    setupFen: raw.fen,
    setupMove,
    startFen,
    solution,
    solverColor: pos.turn,
    rating: raw.rating,
    ratingDeviation: raw.ratingDeviation,
    themes: raw.themes,
    openingTags: raw.openingTags,
    gameUrl: raw.gameUrl,
  });
}
