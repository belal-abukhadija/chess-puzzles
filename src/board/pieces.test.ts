import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { DEFAULT_PIECE_SET, PIECE_SETS, isPieceSet } from './pieceSets';

/**
 * The project must never ship chess pieces bearing a cross.
 *
 * This is enforced structurally rather than by trying to detect crosses in the
 * artwork. An earlier attempt to do that — rasterising each king and looking
 * for cross geometry — reported the known-crossed Lichess king as clean, so
 * image analysis is not trustworthy here. What *is* checkable is provenance:
 * every piece on the board comes from a set drawn by this project, and no
 * third-party piece artwork is imported at all.
 */

const PIECES_CSS = readFileSync('src/board/pieces.css', 'utf8');
const BOARD_CSS = readFileSync('src/board/board.css', 'utf8');

const ROLES = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'] as const;
const COLOURS = ['white', 'black'] as const;

describe('piece artwork provenance', () => {
  test('no third-party piece stylesheet is imported', () => {
    // Chessground's piece stylesheets embed cburnett, whose king and bishop
    // both carry a cross. Importing any of them would put that artwork back in
    // the bundle even with no set referencing it.
    const imports = [...BOARD_CSS.matchAll(/@import\s+'([^']+)'/g)].map((m) => m[1]!);
    const thirdPartyPieces = imports.filter(
      (href) => href.includes('chessground') && !href.includes('base'),
    );

    expect(thirdPartyPieces).toEqual([]);
  });

  test('every piece image comes from a set this project draws', () => {
    const generated = new Set(readdirSync('src/board/pieces'));
    const referenced = [...PIECES_CSS.matchAll(/url\('\.\/pieces\/([^/]+)\//g)].map((m) => m[1]!);

    expect(referenced.length).toBeGreaterThan(0);
    for (const set of new Set(referenced)) expect(generated.has(set)).toBe(true);
  });

  test('no data URI is inlined into the piece stylesheet', () => {
    expect(PIECES_CSS).not.toContain('data:image');
  });

  test('every registered set has all twelve pieces on disk', () => {
    for (const set of PIECE_SETS) {
      const files = readdirSync(`src/board/pieces/${set.id}`).filter((f) => f.endsWith('.svg'));
      expect(files, `${set.id} is missing pieces`).toHaveLength(12);
    }
  });

  test('a board with no set selected still gets our artwork', () => {
    // Guards the fallback: without an attribute-less rule the board would fall
    // through to whatever the renderer supplies by default.
    for (const role of ROLES) {
      for (const colour of COLOURS) {
        expect(PIECES_CSS, `${role} ${colour} has no default`).toContain(
          `.cg-wrap piece.${role}.${colour} {`,
        );
      }
    }
  });

  test('the default set is one that is actually registered', () => {
    expect(isPieceSet(DEFAULT_PIECE_SET)).toBe(true);
  });

  test('a stored preference for a removed set is rejected, not honoured', () => {
    // Anyone who had the Lichess set selected must fall back, not keep it.
    expect(isPieceSet('cburnett')).toBe(false);
  });
});
