import { useState } from 'react';
import { Board } from '@/board/Board';
import { PlyRibbon } from '@/ui/PlyRibbon';
import type { Difficulty } from '@/engine/selector';
import { usePuzzleSession } from './usePuzzleSession';
import './training.css';

const DIFFICULTIES: readonly Difficulty[] = ['easiest', 'easier', 'normal', 'harder', 'hardest'];

/** `?p=<index>` links to one specific puzzle, for sharing and for tests. */
function permalinkIndex(): number | undefined {
  const raw = new URLSearchParams(window.location.search).get('p');
  if (raw === null) return undefined;
  const index = Number(raw);
  return Number.isInteger(index) && index >= 0 ? index : undefined;
}

export function Training() {
  const [rating] = useState(1500);
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [fixedIndex] = useState(permalinkIndex);
  const session = usePuzzleSession(rating, difficulty, { fixedIndex });

  const { state, phase, feedback } = session;
  const puzzle = state?.puzzle;

  // Solver moves are the even indices of the solution.
  const totalPlies = puzzle ? Math.ceil(puzzle.solution.length / 2) : 1;
  const donePlies = state ? Math.floor(state.index / 2) : 0;

  const turnLabel =
    puzzle?.solverColor === 'white' ? 'White to play' : puzzle ? 'Black to play' : '';

  return (
    <main className="training" id="main">
      <div className="training__board">
        {puzzle && (
          <Board
            fen={session.fen}
            orientation={puzzle.solverColor}
            lastMove={session.lastMove ? [session.lastMove] : undefined}
            interactive={phase === 'awaiting'}
            onMove={session.play}
          />
        )}
        {!puzzle && <div className="training__placeholder" />}
      </div>

      <aside className="training__panel">
        <header className="panel__head">
          <p className="eyebrow">Training</p>
          <p className="panel__turn">{turnLabel}</p>
        </header>

        {puzzle && (
          <div className="panel__block">
            <PlyRibbon
              total={totalPlies}
              done={donePlies}
              wrong={feedback?.kind === 'wrong' && phase === 'awaiting'}
            />
            <p className="panel__hint">
              {totalPlies === 1
                ? 'One move wins.'
                : `Find the line. ${totalPlies} moves.`}
            </p>
          </div>
        )}

        <div className="panel__block">
          <p className="eyebrow">Your rating</p>
          <p className="panel__rating tabular">{rating}</p>
        </div>

        <div className="panel__block">
          <p className="eyebrow">Difficulty</p>
          <div className="segmented" role="group" aria-label="Difficulty">
            {DIFFICULTIES.map((level) => (
              <button
                key={level}
                type="button"
                className="segmented__option"
                aria-pressed={level === difficulty}
                onClick={() => setDifficulty(level)}
              >
                {level}
              </button>
            ))}
          </div>
        </div>

        <div
          className="panel__status"
          data-testid="status"
          data-phase={phase}
          data-kind={feedback?.kind}
          aria-live="polite"
        >
          {phase === 'loading' && 'Loading a puzzle…'}
          {phase === 'error' && `Could not load a puzzle. ${session.error ?? ''}`}
          {phase === 'intro' && 'Watch the last move.'}
          {phase === 'awaiting' && feedback?.kind === 'wrong' && 'Not that one. Try again.'}
          {phase === 'awaiting' && feedback?.kind !== 'wrong' && 'Your move.'}
          {phase === 'replying' && 'Good.'}
          {phase === 'solved' && 'Solved.'}
        </div>

        {phase === 'solved' && (
          <button type="button" className="button button--primary" onClick={session.next}>
            Next puzzle
          </button>
        )}

        {puzzle && phase !== 'solved' && (
          <button type="button" className="button" onClick={session.next}>
            Skip
          </button>
        )}

        {puzzle && phase === 'solved' && (
          <ul className="themes" aria-label="Themes">
            {puzzle.themes.slice(0, 6).map((theme) => (
              <li key={theme} className="themes__chip">
                {theme}
              </li>
            ))}
          </ul>
        )}
      </aside>
    </main>
  );
}
