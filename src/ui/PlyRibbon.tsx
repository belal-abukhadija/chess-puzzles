import './ply-ribbon.css';

/**
 * The solution line, one cell per solver move.
 *
 * This is the app's signature device. A puzzle is a forced sequence, so its
 * shape is real information: the number of cells tells you how deep the line
 * runs before you play a move, which is the honest way to say "this is a mate
 * in three" without naming the theme and giving the answer away.
 *
 * Storm reuses it as the combo bar and Streak as the chain, so the same object
 * means "progress through a forced line" everywhere in the app.
 */
export interface PlyRibbonProps {
  /** Number of moves the solver must find. */
  total: number;
  /** How many are done. */
  done: number;
  /** Flashes the current cell when a move is rejected. */
  wrong?: boolean;
}

export function PlyRibbon({ total, done, wrong = false }: PlyRibbonProps) {
  return (
    <ol className="ply" aria-label={`Move ${Math.min(done + 1, total)} of ${total}`}>
      {Array.from({ length: total }, (_, i) => {
        const state = i < done ? 'done' : i === done ? 'current' : 'todo';
        return (
          <li
            key={i}
            className="ply__cell"
            data-state={state}
            data-wrong={wrong && state === 'current' ? '' : undefined}
          >
            <span className="sr-only">
              {state === 'done' ? 'solved' : state === 'current' ? 'current move' : 'to come'}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
