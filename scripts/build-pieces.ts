/**
 * Generate the SVG files for Zugzwang's own piece sets.
 *
 *   npm run pieces:build
 *
 * Geometry lives in one place (`scripts/pieces/geometry.ts`) and both colours
 * are emitted from it, so a shape is only ever drawn once. Output is committed
 * — Chessground loads pieces as CSS background images, which need real files.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MONOGRAM_LETTERS, PIECE_CODES, STAUNTON } from './pieces/geometry.js';
import type { PieceCode } from './pieces/geometry.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src', 'board', 'pieces');

/**
 * White is a light fill with a dark outline; black is a dark fill with a light
 * outline. Both keep a strong outline so pieces stay legible on either board
 * colour, which is what makes one set work across every board theme.
 */
const COLOURS = {
  w: { fill: '#FAFAF8', stroke: '#1F1F1D', detail: '#1F1F1D' },
  b: { fill: '#2A2926', stroke: '#0B0B0A', detail: '#D9D7D0' },
} as const;

type Side = keyof typeof COLOURS;

function svg(body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">${body}</svg>`;
}

function stauntonPiece(code: PieceCode, side: Side): string {
  const c = COLOURS[side];
  const shape = STAUNTON[code];

  const filled = shape.paths.map((d) => `<path d="${d}"/>`).join('');
  const detail = (shape.details ?? [])
    .map((d) => `<path d="${d}" fill="none" stroke="${c.detail}" stroke-width="1.1"/>`)
    .join('');

  return svg(
    `<g fill="${c.fill}" stroke="${c.stroke}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${filled}</g>${detail}`,
  );
}

function monogramPiece(code: PieceCode, side: Side): string {
  const c = COLOURS[side];
  return svg(
    `<circle cx="22.5" cy="22.5" r="16" fill="${c.fill}" stroke="${c.stroke}" stroke-width="1.8"/>` +
      `<text x="22.5" y="23" fill="${c.stroke}" font-family="'IBM Plex Mono',ui-monospace,monospace"` +
      ` font-size="19" font-weight="600" text-anchor="middle" dominant-baseline="central">` +
      `${MONOGRAM_LETTERS[code]}</text>`,
  );
}

const SETS = {
  staunton: stauntonPiece,
  monogram: monogramPiece,
} as const;

const ROLE_TO_CODE: Readonly<Record<string, PieceCode>> = {
  king: 'K',
  queen: 'Q',
  rook: 'R',
  bishop: 'B',
  knight: 'N',
  pawn: 'P',
};

/**
 * Unpack Chessground's cburnett artwork into files.
 *
 * It ships as base64 data URIs inside a stylesheet, which means it cannot be
 * previewed with a plain <img> or scoped per-element the way our own sets can.
 * Extracting it makes every set uniform — same files, same CSS shape, same
 * preview mechanism — instead of one special case threaded through the cascade.
 *
 * cburnett is GPL-2.0+/CC-BY-SA by Colin M.L. Burnett, compatible with this
 * project's GPL-3.0 and credited in the README.
 */
async function extractCburnett(): Promise<number> {
  const css = await readFile(
    join(ROOT, 'node_modules', '@lichess-org', 'chessground', 'assets', 'chessground.cburnett.css'),
    'utf8',
  );

  const dir = join(OUT, 'cburnett');
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const rule =
    /piece\.(king|queen|rook|bishop|knight|pawn)\.(white|black)\s*\{\s*background-image:\s*url\('data:image\/svg\+xml;base64,([^']+)'\)/g;

  let written = 0;
  for (const match of css.matchAll(rule)) {
    const [, role, colour, base64] = match as unknown as [string, string, string, string];
    const code = ROLE_TO_CODE[role];
    if (!code) continue;
    const side = colour === 'white' ? 'w' : 'b';
    await writeFile(join(dir, `${side}${code}.svg`), Buffer.from(base64, 'base64'), 'utf8');
    written++;
  }

  if (written !== 12) {
    throw new Error(`Expected 12 cburnett pieces, extracted ${written}`);
  }
  return written;
}

async function main(): Promise<void> {
  let written = 0;
  for (const [name, render] of Object.entries(SETS)) {
    const dir = join(OUT, name);
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });

    for (const side of ['w', 'b'] as Side[]) {
      for (const code of PIECE_CODES) {
        await writeFile(join(dir, `${side}${code}.svg`), render(code, side), 'utf8');
        written++;
      }
    }
    process.stdout.write(`  ${name}: 12 pieces\n`);
  }

  written += await extractCburnett();
  process.stdout.write('  cburnett: 12 pieces (extracted from chessground)\n');

  await writePiecesCss([...Object.keys(SETS), 'cburnett']);
  process.stdout.write(`Wrote ${written} SVGs and pieces.css to ${OUT}\n`);
}

/**
 * Emit the stylesheet that switches sets.
 *
 * Generated rather than hand-written so a set can never be half-wired: the
 * files and the CSS that points at them come from the same loop.
 */
async function writePiecesCss(sets: readonly string[]): Promise<void> {
  const roles = Object.entries(ROLE_TO_CODE);
  const blocks = sets.map((set) => {
    const rules = roles.flatMap(([role, code]) =>
      (['white', 'black'] as const).map((colour) => {
        const side = colour === 'white' ? 'w' : 'b';
        return (
          `:root[data-pieces='${set}'] .cg-wrap piece.${role}.${colour} {\n` +
          `  background-image: url('./pieces/${set}/${side}${code}.svg');\n}`
        );
      }),
    );
    return `/* ---- ${set} ---- */\n${rules.join('\n')}`;
  });

  const header =
    '/*\n' +
    ' * GENERATED by scripts/build-pieces.ts — do not edit by hand.\n' +
    ' *\n' +
    ' * Chessground renders pieces as CSS background images, so switching sets\n' +
    ' * means swapping those images. The `data-pieces` attribute on <html>\n' +
    ' * selects which set wins; Vite fingerprints the URLs at build time.\n' +
    ' */\n\n';

  await writeFile(join(ROOT, 'src', 'board', 'pieces.css'), header + blocks.join('\n\n') + '\n');
}

await main();
