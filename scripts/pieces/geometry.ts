/**
 * Piece geometry for Zugzwang's own piece sets.
 *
 * Every shape here is drawn from scratch, which is how the cross-free
 * requirement is *guaranteed* rather than assumed: there is no inherited
 * artwork to audit. The king is topped with a plain rounded finial, and the
 * queen's coronet and bishop's mitre carry no cross or cruciform slit.
 *
 * Coordinates are a 45x45 viewBox to match Chessground's convention, so these
 * drop straight into the same CSS slots as any other set.
 */

export type PieceCode = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';

export const PIECE_CODES: readonly PieceCode[] = ['K', 'Q', 'R', 'B', 'N', 'P'];

export const PIECE_ROLES: Readonly<Record<PieceCode, string>> = {
  K: 'king',
  Q: 'queen',
  R: 'rook',
  B: 'bishop',
  N: 'knight',
  P: 'pawn',
};

/** The foot every piece stands on, so the set reads as one family. */
const FOOT = 'M9.6 40.2h25.8a1.6 1.6 0 0 0 0-3.2H9.6a1.6 1.6 0 0 0 0 3.2z';

/** The plinth between body and foot. */
const PLINTH = 'M12.9 37h19.2l-1.5-3.4H14.4z';

export interface PieceShape {
  /** Filled outlines, drawn in the piece colour with an outline stroke. */
  paths: readonly string[];
  /** Thin detail strokes drawn on top in the outline colour only. */
  details?: readonly string[];
}

export const STAUNTON: Readonly<Record<PieceCode, PieceShape>> = {
  /*
   * King: a plain rounded finial where a Staunton king would carry a cross.
   * The orb is a closed circle with no vertical or horizontal bar through it.
   */
  K: {
    paths: [
      'M22.5 5.2a3 3 0 0 1 0 6 3 3 0 0 1 0-6z',
      'M21.4 11.4h2.2v3.4h-2.2z',
      'M11.4 18.1c2.4.5 4.6-.3 6.4-2.3 1.4 2.2 2.9 3.3 4.7 3.3s3.3-1.1 4.7-3.3c1.8 2 4 2.8 6.4 2.3-1 6-2.1 11.3-2.6 15.5H14c-.5-4.2-1.6-9.5-2.6-15.5z',
      PLINTH,
      FOOT,
    ],
    details: ['M15.6 24.2h13.8', 'M15.1 28.6h14.8'],
  },

  /* Queen: a five-point coronet with plain balls. No cross, no orb-and-cross. */
  Q: {
    paths: [
      'M8.8 10.6a2.1 2.1 0 0 1 0 4.2 2.1 2.1 0 0 1 0-4.2z',
      'M16 7.6a2.1 2.1 0 0 1 0 4.2 2.1 2.1 0 0 1 0-4.2z',
      'M22.5 6.4a2.1 2.1 0 0 1 0 4.2 2.1 2.1 0 0 1 0-4.2z',
      'M29 7.6a2.1 2.1 0 0 1 0 4.2 2.1 2.1 0 0 1 0-4.2z',
      'M36.2 10.6a2.1 2.1 0 0 1 0 4.2 2.1 2.1 0 0 1 0-4.2z',
      'M10 15.9l3.5 3.1 1.9-6.2 2.6 5.6 2.4-6.4 2.1 6.6 2.1-6.6 2.4 6.4 2.6-5.6 1.9 6.2 3.5-3.1c-1.1 6.9-2.2 13.2-2.7 17.7H12.7c-.5-4.5-1.6-10.8-2.7-17.7z',
      PLINTH,
      FOOT,
    ],
    details: ['M14.4 26h16.2', 'M13.9 30.2h17.2'],
  },

  /* Rook: four merlons, straight shaft. */
  R: {
    paths: [
      'M11.6 10.4h3.6v3h2.6v-3h4.2v3h2.6v-3h4.2v3h2.6v-3h3.6v9.4H11.6z',
      'M13.9 19.8h17.2l-1.4 2.9H15.3z',
      'M15.3 22.7h14.4l1.2 10.9H14.1z',
      PLINTH,
      FOOT,
    ],
    details: ['M15.3 22.7h14.4'],
  },

  /*
   * Bishop: a plain mitre with a small ball finial. The traditional mitre slit
   * is deliberately omitted — drawn as a cross-slit it reads as a cross, and
   * the shape is perfectly legible without it.
   */
  B: {
    paths: [
      'M22.5 7.4a2.3 2.3 0 0 1 0 4.6 2.3 2.3 0 0 1 0-4.6z',
      'M22.5 12.2c4.1 2.9 6.6 6.7 6.6 10.1 0 2.8-1.4 5.2-3.6 6.5h-6c-2.2-1.3-3.6-3.7-3.6-6.5 0-3.4 2.5-7.2 6.6-10.1z',
      'M16.6 28.5h11.8l1.5 5.1H15.1z',
      PLINTH,
      FOOT,
    ],
    details: ['M18.4 24.4h8.2'],
  },

  /* Knight: the horse head, facing the a-file as convention has it. */
  N: {
    paths: [
      'M21.6 10.6c2.6 0 5 1.3 7.3 3.9 2.6 3 4.1 6.9 4.6 11.7.3 3 .3 5.7.1 8.2H14.3c0-2.2.5-4.2 1.6-6 .9-1.6 2.3-3.2 4.1-4.9 1.2-1.1 1.8-2 1.9-2.6-1.4.8-2.7 1.6-3.8 2.6-1.4 1.2-2.6 2.1-3.6 2.6-1 .5-2 .6-2.9.3-.9-.4-1.4-1.1-1.4-2.2 0-1.5.7-3.3 2.1-5.4 1.5-2.2 3-4.1 4.7-5.7 1.5-1.5 2.9-2.6 4.1-3.4l.5-1.5z',
      PLINTH,
      FOOT,
    ],
    details: ['M16.4 17.8a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8z'],
  },

  /* Pawn: ball, collar, flared body. */
  P: {
    paths: [
      'M22.5 12.8a4.4 4.4 0 0 1 0 8.8 4.4 4.4 0 0 1 0-8.8z',
      'M17.8 21.8h9.4l-1.1 2.4H18.9z',
      'M18.6 24.2h7.8c.9 3.6 2.4 6.9 4.1 9.4H14.5c1.7-2.5 3.2-5.8 4.1-9.4z',
      PLINTH,
      FOOT,
    ],
  },
};

/** Letter forms for the Monogram set, drawn as text rather than outlines. */
export const MONOGRAM_LETTERS: Readonly<Record<PieceCode, string>> = {
  K: 'K',
  Q: 'Q',
  R: 'R',
  B: 'B',
  N: 'N',
  P: 'P',
};
