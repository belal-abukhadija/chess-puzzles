/**
 * The piece sets a user can choose between.
 *
 * `staunton` and `monogram` are drawn by this project (see
 * `scripts/pieces/geometry.ts`), which is what makes the cross-free guarantee
 * a property of the artwork rather than a claim about someone else's.
 */
export interface PieceSet {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

export const PIECE_SETS: readonly PieceSet[] = [
  {
    id: 'staunton',
    name: 'Staunton',
    description: 'Familiar tournament shapes, with a rounded finial on the king.',
  },
  {
    id: 'monogram',
    name: 'Monogram',
    description: 'Each piece as its letter. Clearest at small sizes.',
  },
];

export const DEFAULT_PIECE_SET = 'staunton';

export const isPieceSet = (value: string): boolean => PIECE_SETS.some((s) => s.id === value);
