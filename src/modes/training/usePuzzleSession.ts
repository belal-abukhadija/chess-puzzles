import { useCallback, useEffect, useRef, useState } from 'react';
import { indexRangeForRating, loadManifest, loadPuzzle } from '@/data/repository';
import { applyUci } from '@/engine/position';
import { playMove, startSolve } from '@/engine/session';
import type { SolveState } from '@/engine/session';
import { targetBand } from '@/engine/selector';
import type { Difficulty } from '@/engine/selector';
import type { Uci } from '@/engine/types';

/** How long the position sits before the opponent's setup move is played in. */
const SETUP_DELAY_MS = 550;
/** Pause before the opponent answers, so the reply reads as a response. */
const REPLY_DELAY_MS = 420;

export type Phase = 'loading' | 'intro' | 'awaiting' | 'replying' | 'solved' | 'error';

export interface Feedback {
  kind: 'wrong' | 'correct' | 'solved';
  /** Bumped on every event so the UI can re-trigger an animation. */
  nonce: number;
}

export interface PuzzleSession {
  phase: Phase;
  state: SolveState | undefined;
  /** What the board should display right now. */
  fen: string;
  lastMove: Uci | undefined;
  feedback: Feedback | undefined;
  error: string | undefined;
  play: (uci: Uci) => void;
  next: () => void;
}

export interface SessionOptions {
  /**
   * Load one specific puzzle by global index instead of picking by rating.
   *
   * Drives the `?p=` permalink, so a puzzle can be shared or linked to, and
   * gives tests a fixed position to work against.
   */
  fixedIndex?: number | undefined;
}

export function usePuzzleSession(
  rating: number,
  difficulty: Difficulty,
  options: SessionOptions = {},
): PuzzleSession {
  const { fixedIndex } = options;
  const [state, setState] = useState<SolveState>();
  const [phase, setPhase] = useState<Phase>('loading');
  const [fen, setFen] = useState('');
  const [lastMove, setLastMove] = useState<Uci>();
  const [feedback, setFeedback] = useState<Feedback>();
  const [error, setError] = useState<string>();
  const [token, setToken] = useState(0);

  /** Latest state, so `play` never closes over a stale value. */
  const latest = useRef<SolveState>(undefined);
  const timers = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    let cancelled = false;
    clearTimers();
    setPhase('loading');
    setFeedback(undefined);
    setError(undefined);

    void (async () => {
      try {
        const manifest = await loadManifest();
        let index = fixedIndex;
        if (index === undefined) {
          const band = targetBand(rating, difficulty);
          const { start, end } = indexRangeForRating(manifest, band.min, band.max);
          index = start + Math.floor(Math.random() * Math.max(1, end - start));
        }

        const puzzle = await loadPuzzle(index);
        if (cancelled) return;

        const fresh = startSolve(puzzle);
        latest.current = fresh;
        setState(fresh);

        // Show the position *before* the opponent's move, then play it in.
        // Skipping this would present a position that never occurred and hide
        // which piece just moved — the whole point of the setup ply.
        setFen(puzzle.setupFen);
        setLastMove(undefined);
        setPhase('intro');

        later(() => {
          if (cancelled) return;
          setFen(puzzle.startFen);
          setLastMove(puzzle.setupMove);
          setPhase('awaiting');
        }, SETUP_DELAY_MS);
      } catch (cause) {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : String(cause));
        setPhase('error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [rating, difficulty, token, fixedIndex, clearTimers, later]);

  const play = useCallback(
    (uci: Uci) => {
      const current = latest.current;
      if (!current || current.status === 'solved') return;

      const result = playMove(current, uci);
      latest.current = result.state;
      setState(result.state);

      if (result.kind === 'wrong') {
        setFeedback({ kind: 'wrong', nonce: Date.now() });
        return;
      }

      if (result.kind === 'solved') {
        setFen(result.state.fen);
        setLastMove(uci);
        setPhase('solved');
        setFeedback({ kind: 'solved', nonce: Date.now() });
        return;
      }

      // Correct. Show the solver's move on its own first — `result.state.fen`
      // already includes the opponent's reply, which must not appear yet.
      setFen(applyUci(current.fen, uci) ?? current.fen);
      setLastMove(uci);
      setPhase('replying');
      setFeedback({ kind: 'correct', nonce: Date.now() });

      later(() => {
        setFen(result.state.fen);
        setLastMove(result.reply);
        setPhase(result.state.status === 'solved' ? 'solved' : 'awaiting');
      }, REPLY_DELAY_MS);
    },
    [later],
  );

  const next = useCallback(() => {
    clearTimers();
    setToken((t) => t + 1);
  }, [clearTimers]);

  return { phase, state, fen, lastMove, feedback, error, play, next };
}
