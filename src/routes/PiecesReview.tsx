import { useEffect, useState } from 'react';
import type { Role } from 'chessops';
import { PiecePreview } from '@/board/PiecePreview';
import { PIECE_SETS } from '@/board/pieceSets';
import './pieces-review.css';

const ROLES: readonly Role[] = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'];
const COLOURS = ['white', 'black'] as const;
const BOARDS = ['green', 'wood', 'slate', 'ink', 'sand'] as const;

/**
 * A contact sheet of every piece in every set, large enough to inspect.
 *
 * This exists for one reason: the cross-free requirement is confirmed by
 * looking, not by an automated scan. An earlier attempt to detect crosses by
 * rasterising and analysing pixels reported the known-crossed Lichess king as
 * clean, so that method cannot be trusted here.
 */
export function PiecesReview() {
  const [board, setBoard] = useState<(typeof BOARDS)[number]>('green');

  useEffect(() => {
    document.title = 'Piece sets — Zugzwang';
  }, []);

  return (
    <main className="review" id="main">
      <header className="review__head">
        <h1>Piece sets</h1>
        <p>
          Check every king, queen, and bishop at size. Nothing shipped may carry a cross.
        </p>
        <div className="review__boards">
          {BOARDS.map((id) => (
            <button
              key={id}
              type="button"
              className="review__board"
              aria-pressed={id === board}
              onClick={() => setBoard(id)}
              data-board={id}
            >
              <span className="review__swatch" aria-hidden="true" />
              {id}
            </button>
          ))}
        </div>
      </header>

      {PIECE_SETS.map((set) => (
        <section key={set.id} className="review__set">
          <h2>
            {set.name}
            <span className={set.crossFree ? 'review__badge' : 'review__badge review__badge--warn'}>
              {set.crossFree ? 'drawn here · cross-free' : 'third-party · has a cross'}
            </span>
          </h2>
          <p className="review__desc">{set.description}</p>

          {COLOURS.map((colour) => (
            <div key={colour} className="review__row" data-board={board}>
              {ROLES.map((role) => (
                <div key={role} className="review__cell" data-shade={ROLES.indexOf(role) % 2}>
                  <PiecePreview set={set.id} role={role} color={colour} />
                  <span className="review__label">{role}</span>
                </div>
              ))}
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
