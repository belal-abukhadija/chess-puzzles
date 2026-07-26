import type { Color, Role } from 'chessops';

/**
 * A single chess piece rendered outside the board, for settings and reviews.
 *
 * Deliberately an `<img>` rather than the `<piece>` element the board uses.
 * The board's artwork comes from CSS keyed on `<html data-pieces>`, which can
 * only ever express the *active* set — a settings screen needs to show several
 * at once, and a nested override would be fighting the cascade. An explicit
 * `src` sidesteps that, and avoids React's warnings about the unknown `piece`
 * tag as a bonus.
 */

const CODES: Readonly<Record<Role, string>> = {
  king: 'K',
  queen: 'Q',
  rook: 'R',
  bishop: 'B',
  knight: 'N',
  pawn: 'P',
};

/** Every generated piece SVG, keyed by path, resolved to a hashed URL. */
const FILES = import.meta.glob('./pieces/*/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

export function pieceUrl(set: string, role: Role, color: Color): string | undefined {
  const side = color === 'white' ? 'w' : 'b';
  return FILES[`./pieces/${set}/${side}${CODES[role]}.svg`];
}

export interface PiecePreviewProps {
  set: string;
  role: Role;
  color: Color;
  className?: string | undefined;
}

export function PiecePreview({ set, role, color, className }: PiecePreviewProps) {
  const src = pieceUrl(set, role, color);
  if (!src) return null;
  return <img className={className} src={src} alt="" aria-hidden="true" />;
}
