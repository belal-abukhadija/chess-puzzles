import { Result } from '@badrap/result';
import { makeFen } from 'chessops/fen';
import type { Chess } from 'chessops/chess';
import { playUciOn, positionFromFen } from './position.js';
import { PuzzleError, PuzzleErrorReason } from './types.js';
import type { Puzzle, RawPuzzle, Uci } from './types.js';

/** Play a move, mutating `pos`, and fail loudly if it is not legal. */
function playUci(pos: Chess, uci: Uci, puzzleId: string): Result<undefined, PuzzleError> {
  return playUciOn(pos, uci)
    ? Result.ok(undefined)
    : Result.err(new PuzzleError(PuzzleErrorReason.IllegalMove, puzzleId, uci));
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

  const pos = positionFromFen(raw.fen);
  if (!pos) {
    return Result.err(new PuzzleError(PuzzleErrorReason.BadFen, raw.id, raw.fen));
  }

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
