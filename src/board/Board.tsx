import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chessground } from '@lichess-org/chessground';
// Subpaths omit the extension: the package maps "./*" to "./dist/*.js".
import type { Api as CgApi } from '@lichess-org/chessground/api';
import type { Key } from '@lichess-org/chessground/types';
import { chessgroundDests } from 'chessops/compat';
import { makeSquare, parseSquare, roleToChar } from 'chessops/util';
import type { Color, Role } from 'chessops';
import { positionFromFen } from '@/engine/position';
import type { Uci } from '@/engine/types';
import { PromotionPicker } from './PromotionPicker';
import './board.css';

export interface BoardProps {
  fen: string;
  /** Which way up the board sits. The solver's colour unless flipped. */
  orientation: Color;
  /** Squares to highlight as the move that just happened. */
  lastMove?: readonly [Uci] | undefined;
  /** Squares a hint is pointing at, e.g. the piece that should move. */
  hintSquares?: readonly string[] | undefined;
  /** False while the opponent is replying or the puzzle is over. */
  interactive: boolean;
  /** Hide file and rank labels. */
  showCoordinates?: boolean;
  /** Active piece set, so the promotion picker matches the board. */
  pieceSet: string;
  /** Motion preference: 'full', 'fast', or 'none'. */
  motion?: string | undefined;
  onMove: (uci: Uci) => void;
}

interface PendingPromotion {
  from: Key;
  to: Key;
}

const lastMoveKeys = (uci: Uci | undefined): Key[] | undefined => {
  if (!uci || uci.length < 4) return undefined;
  return [uci.slice(0, 2) as Key, uci.slice(2, 4) as Key];
};

export function Board({
  fen,
  orientation,
  lastMove,
  hintSquares,
  interactive,
  showCoordinates = true,
  pieceSet,
  motion = 'full',
  onMove,
}: BoardProps) {
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<CgApi>(null);
  const [promotion, setPromotion] = useState<PendingPromotion | undefined>();

  const position = useMemo(() => positionFromFen(fen), [fen]);

  /**
   * Chessground has no concept of promotion — it just moves the pawn. We
   * intercept, ask which piece, and only then report a move upwards.
   */
  const needsPromotion = useCallback(
    (from: Key, to: Key): boolean => {
      if (!position) return false;
      const square = parseSquare(from);
      if (square === undefined) return false;
      const piece = position.board.get(square);
      if (!piece || piece.role !== 'pawn') return false;
      const rank = to[1];
      return (piece.color === 'white' && rank === '8') || (piece.color === 'black' && rank === '1');
    },
    [position],
  );

  const handleAfter = useCallback(
    (from: Key, to: Key) => {
      if (needsPromotion(from, to)) {
        setPromotion({ from, to });
        return;
      }
      onMove(`${from}${to}`);
    },
    [needsPromotion, onMove],
  );

  const choosePromotion = useCallback(
    (role: Role) => {
      if (!promotion) return;
      const { from, to } = promotion;
      setPromotion(undefined);
      onMove(`${from}${to}${roleToChar(role)}`);
    },
    [promotion, onMove],
  );

  const cancelPromotion = useCallback(() => {
    setPromotion(undefined);
    // Put the pawn back where it started.
    api.current?.set({ fen });
  }, [fen]);

  useEffect(() => {
    if (!mount.current) return;
    const instance = Chessground(mount.current, {
      coordinates: false,
      addDimensionsCssVarsTo: mount.current,
      // Both castling encodings reach our validator, so either is fine here.
      movable: { rookCastle: true, showDests: true, events: { after: handleAfter } },
      premovable: { enabled: false },
      drawable: { enabled: false },
      animation: { enabled: true, duration: 200 },
    });
    api.current = instance;
    // Dev-only handle. Board bugs are invisible from the DOM alone — chessground
    // keeps movability and destinations in JS state — so expose it for
    // debugging and end-to-end tests. Stripped from production builds.
    if (import.meta.env.DEV) {
      (window as unknown as { __board?: CgApi }).__board = instance;
    }
    return () => {
      instance.destroy();
      api.current = null;
    };
    // Created once; every subsequent change goes through the sync effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the `after` handler fresh without tearing the board down.
  useEffect(() => {
    api.current?.set({ movable: { events: { after: handleAfter } } });
  }, [handleAfter]);

  /**
   * Chessground measures the board once and caches the result, and only
   * re-measures on a *window* resize. Ours is sized by CSS relative to its
   * container, so it can change size with the window never firing — on first
   * layout, when fonts load, or when the side panel wraps. Stale bounds put
   * every piece and highlight at the wrong scale, so observe the element.
   */
  useEffect(() => {
    const element = mount.current;
    if (!element) return;
    const observer = new ResizeObserver(() => api.current?.redrawAll());
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const cg = api.current;
    if (!cg || !position) return;

    const turn = position.turn;
    // Movability follows the side to move, not the orientation: flipping the
    // board is a viewing choice and must not take the pieces away.
    const canMove = interactive && !promotion;
    const highlight = lastMoveKeys(lastMove?.[0]);

    // Hints ride on chessground's custom square classes, so they paint under
    // the pieces exactly like the last-move highlight rather than as an overlay.
    const custom = new Map<Key, string>();
    for (const square of hintSquares ?? []) custom.set(square as Key, 'hint');

    /*
     * Interactivity is expressed through `movable.color` and `dests`, never
     * through `viewOnly`.
     *
     * `viewOnly` is for permanently static diagrams. Chessground binds its
     * mousedown listener in `bindBoard`, which returns early when `viewOnly`
     * is set — and `redrawAll()` re-runs `bindBoard`. So a redraw that happens
     * while `viewOnly` is true (ours fires on resize, which readily coincides
     * with loading) leaves the board permanently deaf to input, because
     * clearing `viewOnly` afterwards never re-binds. Withholding `movable.color`
     * blocks moves just as effectively and survives redraws.
     *
     * Optional keys are omitted rather than set to undefined, which
     * exactOptionalPropertyTypes forbids and chessground treats differently.
     */
    cg.set({
      fen,
      orientation,
      // The motion setting has to reach chessground too: piece travel is
      // animated in JS, so the CSS duration tokens never touch it.
      animation: { enabled: motion !== 'none', duration: motion === 'fast' ? 110 : 200 },
      turnColor: turn,
      check: position.isCheck() ? turn : false,
      highlight: { lastMove: true, check: true, custom },
      ...(highlight ? { lastMove: highlight } : {}),
      movable: {
        free: false,
        showDests: true,
        dests: canMove ? chessgroundDests(position) : new Map(),
        ...(canMove ? { color: turn } : {}),
      },
    });
  }, [fen, orientation, lastMove, hintSquares, interactive, position, promotion, motion]);

  const promotionColor = position?.turn ?? orientation;

  return (
    <div className="board">
      <div className="board__frame">
        <div ref={mount} className="board__mount" />
        {promotion && (
          <PromotionPicker
            color={promotionColor}
            file={promotion.to[0] ?? 'a'}
            orientation={orientation}
            pieceSet={pieceSet}
            onChoose={choosePromotion}
            onCancel={cancelPromotion}
          />
        )}
      </div>
      {showCoordinates && <BoardCoordinates orientation={orientation} />}
    </div>
  );
}

/**
 * Coordinates live outside the board element rather than using chessground's
 * built-in labels, so they can be styled and, more importantly, hidden from
 * screen readers that already get the position announced.
 */
function BoardCoordinates({ orientation }: { orientation: Color }) {
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];
  const f = orientation === 'white' ? files : [...files].reverse();
  const r = orientation === 'white' ? ranks : [...ranks].reverse();

  return (
    <>
      <div className="board__files" aria-hidden="true">
        {f.map((file) => (
          <span key={file}>{file}</span>
        ))}
      </div>
      <div className="board__ranks" aria-hidden="true">
        {r.map((rank) => (
          <span key={rank}>{rank}</span>
        ))}
      </div>
    </>
  );
}

export { makeSquare };
