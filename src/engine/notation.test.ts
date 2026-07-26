import { describe, expect, test } from 'vitest';
import { toSanLine } from './notation.js';

/**
 * The move list must read the way a chess player reads, not the way the data
 * is stored: `Nf3+`, not `g1f3`. These cases are the ones that separate a real
 * SAN writer from a naive one.
 */
describe('toSanLine', () => {
  test('writes ordinary moves in algebraic notation', () => {
    const line = toSanLine('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [
      'g1f3',
      'g8f6',
    ]);

    expect(line).toEqual(['Nf3', 'Nf6']);
  });

  test('marks check and checkmate', () => {
    // Back-rank mate: the king is sealed in by its own pawns.
    expect(toSanLine('6k1/5ppp/8/8/8/8/8/RR4K1 w - - 0 1', ['a1a8'])).toEqual(['Ra8#']);
    // Same idea, but the h-pawn is gone so the king escapes to h7: check only.
    expect(toSanLine('6k1/5pp1/8/8/8/8/8/R5K1 w - - 0 1', ['a1a8'])).toEqual(['Ra8+']);
  });

  test('writes castling with the standard symbols', () => {
    expect(toSanLine('4k3/8/8/8/8/8/8/4K2R w K - 0 1', ['e1g1'])).toEqual(['O-O']);
    expect(toSanLine('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1', ['e1c1'])).toEqual(['O-O-O']);
  });

  test('accepts the king-takes-rook castling encoding too', () => {
    expect(toSanLine('4k3/8/8/8/8/8/8/4K2R w K - 0 1', ['e1h1'])).toEqual(['O-O']);
  });

  test('distinguishes promotion pieces', () => {
    expect(toSanLine('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', ['a7a8q'])).toEqual(['a8=Q+']);
    expect(toSanLine('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', ['a7a8n'])).toEqual(['a8=N']);
  });

  test('marks captures, including pawn captures by file', () => {
    // White pawn on e4 takes a black pawn on d5.
    expect(toSanLine('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', ['e4d5'])).toEqual(['exd5']);
  });

  test('disambiguates when two identical pieces can reach the same square', () => {
    // Knights on b1 and f1 can both reach d2, so the file must be named.
    expect(toSanLine('4k3/8/8/8/8/8/8/1N3N1K w - - 0 1', ['b1d2'])).toEqual(['Nbd2']);
  });

  test('returns what it can and stops at the first illegal move', () => {
    const line = toSanLine('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [
      'g1f3',
      'e4e5',
    ]);

    expect(line).toEqual(['Nf3']);
  });

  test('an empty line produces no notation', () => {
    expect(toSanLine('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [])).toEqual([]);
  });
});
