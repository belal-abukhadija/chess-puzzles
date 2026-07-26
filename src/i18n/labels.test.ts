import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { difficultyLabel, openingLabel, themeLabel } from './labels.js';

/**
 * Nothing raw from the dataset may reach a user. `anastasiaMate` is a database
 * key, not English.
 */
describe('themeLabel', () => {
  test('names the mating patterns properly', () => {
    expect(themeLabel('anastasiaMate')).toBe("Anastasia's mate");
    expect(themeLabel('bodenMate')).toBe("Boden's mate");
    expect(themeLabel('backRankMate')).toBe('Back-rank mate');
    expect(themeLabel('smotheredMate')).toBe('Smothered mate');
  });

  test('writes mate-in-N as a phrase, not a key', () => {
    expect(themeLabel('mateIn1')).toBe('Mate in 1');
    expect(themeLabel('mateIn5')).toBe('Mate in 5');
  });

  test('handles the awkward keys that a naive split would mangle', () => {
    expect(themeLabel('attackingF2F7')).toBe('Attacking f2/f7');
    expect(themeLabel('xRayAttack')).toBe('X-ray attack');
    expect(themeLabel('enPassant')).toBe('En passant');
    expect(themeLabel('superGM')).toBe('Super GM');
    expect(themeLabel('masterVsMaster')).toBe('Master vs master');
    expect(themeLabel('underPromotion')).toBe('Underpromotion');
  });

  test('falls back to splitting camelCase for anything unlisted', () => {
    expect(themeLabel('someNewTheme')).toBe('Some new theme');
  });

  test('never returns a string containing a raw camelCase hump', () => {
    // Every theme actually shipped in the dataset must have a human label.
    const manifest = JSON.parse(readFileSync('public/data/manifest.json', 'utf8')) as {
      themes: string[];
    };

    const offenders = manifest.themes.filter((key) => {
      const label = themeLabel(key);
      // A lowercase letter immediately followed by an uppercase one means the
      // key was passed through untouched.
      return /[a-z][A-Z]/.test(label) || label === key;
    });

    expect(offenders).toEqual([]);
  });

  test('never starts a label with a lowercase letter', () => {
    const manifest = JSON.parse(readFileSync('public/data/manifest.json', 'utf8')) as {
      themes: string[];
    };

    // Asserted as "not lowercase" rather than "matches A-Z": labels contain
    // accented capitals such as "Épaulette", and Arabic has no case at all, so
    // an ASCII uppercase test would reject correct labels in both.
    const bad = manifest.themes.filter((k) => /^\p{Ll}/u.test(themeLabel(k)));
    expect(bad).toEqual([]);
  });
});

describe('difficultyLabel', () => {
  test('is written for a person, not a switch statement', () => {
    expect(difficultyLabel('easiest')).toBe('Easiest');
    expect(difficultyLabel('normal')).toBe('Normal');
    expect(difficultyLabel('hardest')).toBe('Hardest');
  });
});

describe('openingLabel', () => {
  test('turns dataset tags into readable names', () => {
    expect(openingLabel('Italian_Game_Classical_Variation')).toBe(
      'Italian Game: Classical Variation',
    );
    expect(openingLabel('Sicilian_Defense')).toBe('Sicilian Defense');
  });
});
