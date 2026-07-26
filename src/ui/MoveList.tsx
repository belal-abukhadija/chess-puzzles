import { useEffect, useRef } from 'react';
import type { Color } from 'chessops';
import './move-list.css';

/**
 * The played line, in notation, as a way of navigating it.
 *
 * Moves are numbered from the puzzle's own starting position rather than the
 * original game's, because that is the only line the solver saw. Pairing is by
 * who moves first: if the solver has black, white's reply belongs to the same
 * numbered pair.
 */
export interface MoveListProps {
  san: readonly string[];
  /** Index into the history: 0 is the start, N is after N moves. */
  cursor: number;
  /** Colour to move at the start of the line. */
  firstMover: Color;
  onSelect: (index: number) => void;
}

export function MoveList({ san, cursor, firstMover, onSelect }: MoveListProps) {
  const active = useRef<HTMLButtonElement>(null);

  // Keep the move under review in view when navigating by keyboard.
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [cursor]);

  if (san.length === 0) {
    return <p className="moves__empty">Your moves will appear here.</p>;
  }

  const rows: { number: number; first?: string; second?: string; firstIndex: number }[] = [];
  const offset = firstMover === 'white' ? 0 : 1;

  san.forEach((move, i) => {
    const slot = i + offset;
    const row = Math.floor(slot / 2);
    rows[row] ??= { number: row + 1, firstIndex: i + 1 - (slot % 2) };
    if (slot % 2 === 0) rows[row]!.first = move;
    else rows[row]!.second = move;
  });

  return (
    <ol className="moves">
      {rows.map((row, r) => {
        const firstIndex = r * 2 + 1 - offset;
        const secondIndex = firstIndex + 1;
        return (
          <li key={row.number} className="moves__row">
            <span className="moves__number tabular">{row.number}.</span>
            {row.first ? (
              <button
                ref={cursor === firstIndex ? active : undefined}
                type="button"
                className="moves__move"
                aria-current={cursor === firstIndex ? 'step' : undefined}
                onClick={() => onSelect(firstIndex)}
              >
                {row.first}
              </button>
            ) : (
              <span className="moves__move moves__move--empty">…</span>
            )}
            {row.second && (
              <button
                ref={cursor === secondIndex ? active : undefined}
                type="button"
                className="moves__move"
                aria-current={cursor === secondIndex ? 'step' : undefined}
                onClick={() => onSelect(secondIndex)}
              >
                {row.second}
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
