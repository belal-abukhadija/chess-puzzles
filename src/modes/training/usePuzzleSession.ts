import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { indexRangeForRating, loadManifest, loadPuzzle } from '@/data/repository';
import { buildHistory } from '@/engine/history';
import type { History } from '@/engine/history';
import { applyUci } from '@/engine/position';
import { playMove, startSolve } from '@/engine/session';
import type { SolveState } from '@/engine/session';
import { targetBand } from '@/engine/selector';
import type { Difficulty } from '@/engine/selector';
import type { Puzzle, Uci } from '@/engine/types';
import { loadProfile, recordAttempt, saveProfile } from '@/store/profile';
import type { Profile } from '@/store/profile';

/** How long the position sits before the opponent's setup move is played in. */
const SETUP_DELAY_MS = 550;
/** Pause before the opponent answers, so the reply reads as a response. */
const REPLY_DELAY_MS = 420;
/** Pace of the moves when the solution is revealed. */
const REVEAL_STEP_MS = 700;

export type Phase = 'loading' | 'intro' | 'awaiting' | 'replying' | 'solved' | 'failed' | 'error';

export interface Feedback {
  kind: 'wrong' | 'correct' | 'solved';
  nonce: number;
}

/** Which part of the answer a hint has given away so far. */
export type HintLevel = 0 | 1 | 2;

export interface PuzzleSession {
  phase: Phase;
  puzzle: Puzzle | undefined;
  state: SolveState | undefined;
  profile: Profile;
  /** Points won or lost on the puzzle just finished. */
  ratingDelta: number | undefined;

  /** What the board shows — the live position, or an earlier one under review. */
  fen: string;
  lastMove: Uci | undefined;
  /** Squares the current hint is pointing at. */
  hintSquares: readonly string[];
  interactive: boolean;

  history: History;
  cursor: number;
  atLive: boolean;
  canBack: boolean;
  canForward: boolean;

  feedback: Feedback | undefined;
  hintLevel: HintLevel;
  revealed: boolean;
  error: string | undefined;

  play: (uci: Uci) => void;
  next: () => void;
  retry: () => void;
  hint: () => void;
  reveal: () => void;
  goTo: (index: number) => void;
  stepBack: () => void;
  stepForward: () => void;
  goLive: () => void;
  goStart: () => void;
}

export interface SessionOptions {
  /** Load one specific puzzle by global index instead of picking by rating. */
  fixedIndex?: number | undefined;
}

const EMPTY_HISTORY = buildHistory('8/8/8/8/8/8/8/8 w - - 0 1', []);

export function usePuzzleSession(
  difficulty: Difficulty,
  options: SessionOptions = {},
): PuzzleSession {
  const { fixedIndex } = options;

  const [profile, setProfile] = useState<Profile>(loadProfile);
  const [state, setState] = useState<SolveState>();
  const [phase, setPhase] = useState<Phase>('loading');
  const [liveFen, setLiveFen] = useState('');
  const [liveLastMove, setLiveLastMove] = useState<Uci>();
  const [feedback, setFeedback] = useState<Feedback>();
  const [hintLevel, setHintLevel] = useState<HintLevel>(0);
  const [revealed, setRevealed] = useState(false);
  const [ratingDelta, setRatingDelta] = useState<number>();
  const [error, setError] = useState<string>();
  const [token, setToken] = useState(0);
  /** undefined means "follow the live position". */
  const [cursor, setCursor] = useState<number>();

  const latest = useRef<SolveState>(undefined);
  const scored = useRef(false);
  const timers = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const puzzle = state?.puzzle;

  /**
   * The replayable record of the solve. Derived from the moves already played
   * rather than recorded separately, so it can never disagree with the board.
   */
  const history = useMemo(
    () => (puzzle ? buildHistory(puzzle.startFen, state?.line ?? []) : EMPTY_HISTORY),
    [puzzle, state?.line],
  );

  const startPuzzle = useCallback(
    (fresh: Puzzle) => {
      const solve = startSolve(fresh);
      latest.current = solve;
      scored.current = false;
      setState(solve);
      setCursor(undefined);
      setHintLevel(0);
      setRevealed(false);
      setFeedback(undefined);
      setRatingDelta(undefined);

      // Show the position *before* the opponent's move, then play it in.
      // Skipping this would present a position that never occurred and hide
      // which piece just moved.
      setLiveFen(fresh.setupFen);
      setLiveLastMove(undefined);
      setPhase('intro');

      later(() => {
        setLiveFen(fresh.startFen);
        setLiveLastMove(fresh.setupMove);
        setPhase('awaiting');
      }, SETUP_DELAY_MS);
    },
    [later],
  );

  useEffect(() => {
    let cancelled = false;
    clearTimers();
    setPhase('loading');
    setError(undefined);

    void (async () => {
      try {
        const manifest = await loadManifest();
        let index = fixedIndex;
        if (index === undefined) {
          const band = targetBand(profile.rating.rating, difficulty);
          const { start, end } = indexRangeForRating(manifest, band.min, band.max);
          index = start + Math.floor(Math.random() * Math.max(1, end - start));
        }

        const fresh = await loadPuzzle(index);
        if (cancelled) return;
        startPuzzle(fresh);
      } catch (cause) {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : String(cause));
        setPhase('error');
      }
    })();

    return () => {
      cancelled = true;
    };
    // profile.rating is deliberately excluded: re-picking a puzzle every time
    // the rating changes would swap the board out from under a finished solve.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficulty, token, fixedIndex, clearTimers, startPuzzle]);

  /** Score the attempt exactly once, when it finishes. */
  const finish = useCallback(
    (won: boolean) => {
      if (scored.current || !puzzle) return;
      scored.current = true;
      const outcome = recordAttempt(profile, puzzle, won);
      setProfile(outcome.profile);
      saveProfile(outcome.profile);
      setRatingDelta(outcome.delta);
    },
    [profile, puzzle],
  );

  const play = useCallback(
    (uci: Uci) => {
      const current = latest.current;
      if (!current || current.status === 'solved') return;

      const result = playMove(current, uci);
      latest.current = result.state;
      setState(result.state);
      setCursor(undefined);

      if (result.kind === 'wrong') {
        setFeedback({ kind: 'wrong', nonce: Date.now() });
        return;
      }

      setHintLevel(0);

      if (result.kind === 'solved') {
        setLiveFen(result.state.fen);
        setLiveLastMove(uci);
        setPhase('solved');
        setFeedback({ kind: 'solved', nonce: Date.now() });
        finish(result.state.flawless && !revealed);
        return;
      }

      // Show the solver's move on its own first: `result.state.fen` already
      // includes the opponent's reply, which must not appear yet.
      setLiveFen(applyUci(current.fen, uci) ?? current.fen);
      setLiveLastMove(uci);
      setPhase('replying');
      setFeedback({ kind: 'correct', nonce: Date.now() });

      later(() => {
        setLiveFen(result.state.fen);
        setLiveLastMove(result.reply);
        setPhase(result.state.status === 'solved' ? 'solved' : 'awaiting');
      }, REPLY_DELAY_MS);
    },
    [later, finish, revealed],
  );

  const next = useCallback(() => {
    clearTimers();
    setToken((t) => t + 1);
  }, [clearTimers]);

  /** Start the same puzzle over. The attempt is already scored; this is practice. */
  const retry = useCallback(() => {
    if (!puzzle) return;
    clearTimers();
    finish(false);
    startPuzzle(puzzle);
    // Retrying cannot earn the rating back, so keep it marked as revealed.
    setRevealed(true);
  }, [puzzle, clearTimers, finish, startPuzzle]);

  /**
   * Two stages: which piece to move, then where it goes. Asking for either
   * gives up the clean solve, the same rule Lichess and Chess.com apply.
   */
  const hint = useCallback(() => {
    if (!latest.current || latest.current.status === 'solved') return;
    setHintLevel((level) => (level >= 2 ? 2 : ((level + 1) as HintLevel)));
    setRevealed(true);
  }, []);

  /** Play the remaining solution out, move by move. Counts as a failure. */
  const reveal = useCallback(() => {
    const current = latest.current;
    if (!current || !puzzle || current.status === 'solved') return;

    clearTimers();
    setRevealed(true);
    setCursor(undefined);
    finish(false);
    setPhase('replying');

    let fen = current.fen;
    const remaining = puzzle.solution.slice(current.index);
    const played: Uci[] = [...current.line];

    remaining.forEach((uci, i) => {
      later(
        () => {
          const nextFen = applyUci(fen, uci);
          if (!nextFen) return;
          fen = nextFen;
          played.push(uci);
          setLiveFen(nextFen);
          setLiveLastMove(uci);

          if (i === remaining.length - 1) {
            const finished: SolveState = {
              ...current,
              fen: nextFen,
              line: played,
              index: puzzle.solution.length,
              status: 'solved',
              flawless: false,
            };
            latest.current = finished;
            setState(finished);
            setPhase('failed');
          }
        },
        REVEAL_STEP_MS * (i + 1),
      );
    });
  }, [puzzle, clearTimers, later, finish]);

  // ---- History navigation -------------------------------------------------

  const cursorIndex = cursor ?? history.lastIndex;
  const atLive = cursor === undefined || history.isLive(cursor);

  const goTo = useCallback(
    (index: number) => {
      const clamped = Math.min(Math.max(index, 0), history.lastIndex);
      setCursor(history.isLive(clamped) ? undefined : clamped);
    },
    [history],
  );

  const stepBack = useCallback(() => goTo(cursorIndex - 1), [goTo, cursorIndex]);
  const stepForward = useCallback(() => goTo(cursorIndex + 1), [goTo, cursorIndex]);
  const goLive = useCallback(() => setCursor(undefined), []);
  const goStart = useCallback(() => goTo(0), [goTo]);

  // ---- What the board shows ----------------------------------------------

  const fen = atLive ? liveFen : history.fenAt(cursorIndex);
  const lastMove = atLive ? liveLastMove : history.moveAt(cursorIndex);

  const hintSquares = useMemo(() => {
    if (hintLevel === 0 || !puzzle || !state || !atLive) return [];
    const expected = puzzle.solution[state.index];
    if (!expected) return [];
    const from = expected.slice(0, 2);
    return hintLevel === 1 ? [from] : [from, expected.slice(2, 4)];
  }, [hintLevel, puzzle, state, atLive]);

  const interactive = phase === 'awaiting' && atLive;

  return {
    phase,
    puzzle,
    state,
    profile,
    ratingDelta,
    fen,
    lastMove,
    hintSquares,
    interactive,
    history,
    cursor: cursorIndex,
    atLive,
    canBack: cursorIndex > 0,
    canForward: cursorIndex < history.lastIndex,
    feedback,
    hintLevel,
    revealed,
    error,
    play,
    next,
    retry,
    hint,
    reveal,
    goTo,
    stepBack,
    stepForward,
    goLive,
    goStart,
  };
}
