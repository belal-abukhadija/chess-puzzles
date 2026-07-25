import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import type { Color, Role } from 'chessops';

/**
 * All four pieces, always.
 *
 * Underpromotion is a real puzzle theme — over a thousand puzzles in the
 * dataset turn on it — so offering only a queen would make them unsolvable.
 * Knight is second because it is by far the commonest underpromotion.
 */
const CHOICES: readonly Role[] = ['queen', 'knight', 'rook', 'bishop'];

const LABELS: Readonly<Record<string, string>> = {
  queen: 'Promote to queen',
  knight: 'Promote to knight',
  rook: 'Promote to rook',
  bishop: 'Promote to bishop',
};

export interface PromotionPickerProps {
  color: Color;
  /** File the pawn is promoting on, so the picker sits over that column. */
  file: string;
  orientation: Color;
  onChoose: (role: Role) => void;
  onCancel: () => void;
}

export function PromotionPicker({
  color,
  file,
  orientation,
  onChoose,
  onCancel,
}: PromotionPickerProps) {
  const first = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    first.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const index = Math.max(0, 'abcdefgh'.indexOf(file));
  const column = orientation === 'white' ? index : 7 - index;

  return (
    <div className="promotion" role="dialog" aria-modal="true" aria-label="Choose a piece">
      <div className="promotion__scrim" onClick={onCancel} />
      {/*
        `cg-wrap` is what gives the <piece> elements their sprites: the piece-set
        stylesheet selects `.cg-wrap piece.queen.white`. board.css undoes the
        absolute positioning that class also brings with it.
      */}
      <div
        className="cg-wrap promotion__choices"
        style={{ '--column': column } as CSSProperties}
        data-color={color}
      >
        {CHOICES.map((role, i) => (
          <button
            key={role}
            ref={i === 0 ? first : undefined}
            type="button"
            className="promotion__choice"
            onClick={() => onChoose(role)}
          >
            <piece class={`${role} ${color}`} />
            <span className="sr-only">{LABELS[role]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

declare module 'react' {
  // Augmenting React's JSX types requires a namespace; there is no module form.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      piece: React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        class?: string;
      };
    }
  }
}
