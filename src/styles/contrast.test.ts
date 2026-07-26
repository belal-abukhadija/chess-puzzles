import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

/**
 * Text in both themes must clear WCAG AA (4.5:1 for body-sized text).
 *
 * This is a test rather than a one-off check because the failures are invisible
 * by eye: the green primary button sat at 3.4:1 and the muted labels at 3.3:1,
 * and both looked perfectly fine on a good monitor. Tokens get adjusted often,
 * so the guarantee needs to be enforced rather than remembered.
 */

/**
 * Comments are stripped first.
 *
 * A CSS comment that mentions another token by name followed by a colon looks
 * exactly like a declaration to the simple reader below, and swallows the real
 * declaration that follows it.
 */
const CSS = readFileSync('src/styles/tokens.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

type Rgba = [number, number, number, number];

function parseColour(value: string): Rgba | undefined {
  const text = value.trim();

  const hex = /^#([0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }

  const rgb = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (rgb) {
    const parts = rgb[1]!.split(/[,\s/]+/).filter(Boolean).map(Number);
    if (parts.length < 3 || parts.some(Number.isNaN)) return undefined;
    return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1];
  }

  return undefined;
}

/** Read the tokens declared inside one selector block. */
function tokensFor(selector: string): Record<string, Rgba> {
  const start = CSS.indexOf(selector);
  if (start < 0) throw new Error(`selector not found: ${selector}`);
  const open = CSS.indexOf('{', start);
  const close = CSS.indexOf('}', open);
  const body = CSS.slice(open + 1, close);

  const out: Record<string, Rgba> = {};
  for (const match of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    const colour = parseColour(match[2]!);
    if (colour) out[match[1]!] = colour;
  }
  return out;
}

/** Flatten a translucent colour onto an opaque one. */
const over = (fg: Rgba, bg: Rgba): Rgba => [
  fg[0] * fg[3] + bg[0] * (1 - fg[3]),
  fg[1] * fg[3] + bg[1] * (1 - fg[3]),
  fg[2] * fg[3] + bg[2] * (1 - fg[3]),
  1,
];

function luminance([r, g, b]: Rgba): number {
  const channel = (value: number) => {
    const v = value / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(fg: Rgba, bg: Rgba): number {
  const a = luminance(over(fg, bg));
  const b = luminance(bg);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

/** Text pairs that actually occur in the interface. */
const PAIRS: readonly [fg: string, bg: string][] = [
  ['--ink', '--surface'],
  ['--ink', '--bg'],
  ['--ink-dim', '--surface'],
  ['--muted', '--surface'],
  ['--muted', '--bg'],
  ['--muted', '--surface-2'],
  // White label on the green primary button.
  ['--accent-ink', '--accent'],
  // Accent used as text, in chips and the rating delta.
  ['--accent', '--surface'],
  ['--bad', '--surface'],
  ['--good', '--surface'],
];

const THEMES: readonly [name: string, selector: string][] = [
  ['dark', ":root[data-theme='dark']"],
  ['light', ":root[data-theme='light']"],
];

describe.each(THEMES)('%s theme meets WCAG AA', (_name, selector) => {
  const tokens = tokensFor(selector);

  test.each(PAIRS)('%s on %s', (fgName, bgName) => {
    const fg = tokens[fgName];
    const bg = tokens[bgName];
    expect(fg, `${fgName} missing or unparseable`).toBeDefined();
    expect(bg, `${bgName} missing or unparseable`).toBeDefined();

    expect(contrast(fg!, bg!)).toBeGreaterThanOrEqual(4.5);
  });
});
