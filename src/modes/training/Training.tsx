import { useCallback, useEffect, useState } from 'react';
import { Board } from '@/board/Board';
import { difficultyLabel, themeLabel } from '@/i18n/labels';
import type { Difficulty } from '@/engine/selector';
import { Button, Card, Chip, IconButton, Segmented, Stat } from '@/ui/primitives';
import { MoveList } from '@/ui/MoveList';
import { PlyRibbon } from '@/ui/PlyRibbon';
import type { Settings } from '@/store/settings';
import { playCue } from '@/ui/sound';
import { usePuzzleSession } from './usePuzzleSession';
import './training.css';

const DIFFICULTIES: readonly Difficulty[] = ['easiest', 'easier', 'normal', 'harder', 'hardest'];

/** Long enough to read the result and see the last move land. */
const AUTO_ADVANCE_MS = 1600;

/** `?p=<index>` links to one specific puzzle, for sharing and for tests. */
function permalinkIndex(): number | undefined {
  const raw = new URLSearchParams(window.location.search).get('p');
  if (raw === null) return undefined;
  const index = Number(raw);
  return Number.isInteger(index) && index >= 0 ? index : undefined;
}

export interface TrainingProps {
  settings: Settings;
}

export function Training({ settings }: TrainingProps) {
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [fixedIndex] = useState(permalinkIndex);
  const [flipped, setFlipped] = useState(false);
  const session = usePuzzleSession(difficulty, { fixedIndex });

  const { phase, puzzle, state, feedback, history } = session;
  const done = phase === 'solved' || phase === 'failed';
  const failed = phase === 'error';

  const orientation =
    puzzle && flipped
      ? puzzle.solverColor === 'white'
        ? 'black'
        : 'white'
      : (puzzle?.solverColor ?? 'white');

  // A new puzzle is a new board; carrying a flip across would be disorienting.
  useEffect(() => setFlipped(false), [puzzle]);

  /** Sound follows the feedback, so every path that changes it is covered. */
  useEffect(() => {
    if (!settings.sound || !feedback) return;
    playCue(feedback.kind === 'wrong' ? 'wrong' : feedback.kind === 'solved' ? 'solved' : 'move');
  }, [feedback, settings.sound]);

  useEffect(() => {
    if (!settings.autoAdvance || !done) return;
    const timer = window.setTimeout(session.next, AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [settings.autoAdvance, done, session.next]);

  // Solver moves are the even indices of the solution.
  const totalMoves = puzzle ? Math.ceil(puzzle.solution.length / 2) : 1;
  const doneMoves = state ? Math.floor(state.index / 2) : 0;

  /**
   * Keyboard control. Arrows walk the line, which is the fastest way to review
   * a solve; `f` is the conventional flip.
   */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      // A shortcut typed into an open sheet must not reach the board behind it.
      if (target?.closest('[role="dialog"]')) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          session.stepBack();
          break;
        case 'ArrowRight':
          event.preventDefault();
          session.stepForward();
          break;
        case 'Home':
          event.preventDefault();
          session.goStart();
          break;
        case 'End':
          event.preventDefault();
          session.goLive();
          break;
        case 'f':
          setFlipped((current) => !current);
          break;
        case 'h':
          if (!done) session.hint();
          break;
        case 'n':
          session.next();
          break;
        default:
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, done]);

  const statusText = useCallback((): string => {
    if (phase === 'loading') return 'Loading a puzzle…';
    if (phase === 'error') return session.error ?? 'Could not load a puzzle.';
    if (phase === 'intro') return 'Watch the last move.';
    if (!session.atLive) return 'Reviewing an earlier move.';
    if (phase === 'failed') return 'Here is the solution.';
    if (phase === 'solved') return session.revealed ? 'Solved, with help.' : 'Solved.';
    if (phase === 'replying') return 'Good.';
    if (feedback?.kind === 'wrong') return 'Not that one. Try again.';
    return puzzle?.solverColor === 'white' ? 'White to play' : 'Black to play';
  }, [phase, session.error, session.atLive, session.revealed, feedback, puzzle]);

  /*
   * The eyebrow carries the puzzle's own rating rather than repeating the side
   * to move, which the status line below already says. It is also the one piece
   * of context a solver actually wants: how hard this one is supposed to be.
   */
  const eyebrow = puzzle
    ? `Puzzle · ${new Intl.NumberFormat().format(Math.round(puzzle.rating))}`
    : 'Puzzle';

  const hintLabel = session.hintLevel === 0 ? 'Hint' : session.hintLevel === 1 ? 'More' : 'No more';
  const hintExhausted = session.hintLevel >= 2;

  const navigation = (
    <div className="nav-group">
      <IconButton label="First move" onClick={session.goStart} disabled={!session.canBack}>
        ⏮
      </IconButton>
      <IconButton label="Previous move" onClick={session.stepBack} disabled={!session.canBack}>
        ◀
      </IconButton>
      <IconButton label="Next move" onClick={session.stepForward} disabled={!session.canForward}>
        ▶
      </IconButton>
      <IconButton label="Latest move" onClick={session.goLive} disabled={session.atLive}>
        ⏭
      </IconButton>
      <IconButton
        label="Flip board (F)"
        onClick={() => setFlipped((current) => !current)}
        aria-pressed={flipped}
      >
        ⇅
      </IconButton>
    </div>
  );

  return (
    <main className="training" id="main">
      <div className="training__board">
        {puzzle ? (
          <Board
            fen={session.fen}
            orientation={orientation}
            lastMove={session.lastMove ? [session.lastMove] : undefined}
            hintSquares={session.hintSquares}
            interactive={session.interactive}
            showCoordinates={settings.coordinates}
            pieceSet={settings.pieces}
            motion={settings.motion}
            onMove={session.play}
          />
        ) : (
          <div className="training__placeholder" />
        )}
      </div>

      <div className="training__panel">
        <Card padded>
          <div className="panel__top">
            <div>
              <p className="panel__eyebrow">{eyebrow}</p>
              <p
                className="panel__status"
                data-testid="status"
                data-phase={phase}
                data-kind={feedback?.kind}
                aria-live="polite"
              >
                {statusText()}
              </p>
            </div>
            <Stat
              label="Rating"
              value={Math.round(session.profile.rating.rating)}
              delta={done ? session.ratingDelta : undefined}
              size="lg"
            />
          </div>

          <div className="panel__progress">
            <PlyRibbon
              total={totalMoves}
              done={doneMoves}
              wrong={feedback?.kind === 'wrong' && phase === 'awaiting'}
            />
            <span className="panel__progress-label tabular">
              {doneMoves}/{totalMoves}
            </span>
          </div>
        </Card>

        {/* Desktop actions. The mobile bar below carries the same commands. */}
        <div className="panel__actions">
          {failed ? (
            /*
              Loading can fail — a dropped connection, a puzzle that does not
              replay — and without a way out the whole app is over. Retrying
              picks a different puzzle, which also escapes a bad one.
            */
            <Button variant="primary" size="lg" block onClick={session.next}>
              Try again
            </Button>
          ) : done ? (
            <Button variant="primary" size="lg" block onClick={session.next} title="Next (N)">
              Next puzzle
            </Button>
          ) : (
            <>
              <Button
                variant="secondary"
                onClick={session.hint}
                disabled={!puzzle || hintExhausted}
                title="Hint (H)"
              >
                {hintLabel}
              </Button>
              <Button variant="ghost" onClick={session.reveal} disabled={!puzzle}>
                Solution
              </Button>
              <Button variant="ghost" onClick={session.next} disabled={!puzzle} title="Skip (N)">
                Skip
              </Button>
            </>
          )}
        </div>

        <Card title="Moves" action={navigation}>
          <MoveList
            san={history.san}
            cursor={session.cursor}
            firstMover={puzzle?.solverColor ?? 'white'}
            onSelect={session.goTo}
          />
          {done && (
            <div className="panel__retry">
              <Button variant="secondary" block onClick={session.retry}>
                Try this puzzle again
              </Button>
            </div>
          )}
        </Card>

        <Card title="Difficulty">
          <Segmented
            label="Difficulty"
            value={difficulty}
            onChange={setDifficulty}
            options={DIFFICULTIES.map((level) => ({
              value: level,
              label: difficultyLabel(level),
            }))}
          />
        </Card>

        {done && puzzle && (
          <Card title="Themes">
            <ul className="themes">
              {puzzle.themes.slice(0, 8).map((theme) => (
                <li key={theme}>
                  <Chip>{themeLabel(theme)}</Chip>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      {/*
        Mobile action bar. About half of phone use is one-handed and the
        comfortable reach is the bottom third of the screen, so the commands
        that matter during a solve live here rather than below the fold.
      */}
      <div className="actionbar">
        <div className="actionbar__nav">
          <IconButton label="Previous move" onClick={session.stepBack} disabled={!session.canBack}>
            ◀
          </IconButton>
          <IconButton
            label="Next move"
            onClick={session.stepForward}
            disabled={!session.canForward}
          >
            ▶
          </IconButton>
        </div>
        {failed ? (
          <Button variant="primary" size="lg" block onClick={session.next} data-testid="primary">
            Try again
          </Button>
        ) : done ? (
          <Button variant="primary" size="lg" block onClick={session.next} data-testid="primary">
            Next puzzle
          </Button>
        ) : (
          <>
            {/*
              Hint is the prominent one and Solution is quiet. The bright green
              is reserved for moving forward; making "give up" the boldest
              button on screen would be pushing the wrong way.
            */}
            <Button
              variant="secondary"
              onClick={session.hint}
              disabled={!puzzle || hintExhausted}
              data-testid="primary"
            >
              {hintLabel}
            </Button>
            <Button variant="ghost" onClick={session.reveal} disabled={!puzzle}>
              Solution
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
