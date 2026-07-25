/**
 * Turn the Lichess puzzle database into static shards this site can serve from
 * a CDN.
 *
 *   npm run data:build                      full build (downloads ~220 MB)
 *   npm run data:build -- --limit 200000    stop after N rows, for development
 *   npm run data:build -- --input file.zst  use a local copy instead
 *   npm run data:build -- --out public/data/fixtures --limit 20000
 *
 * Source: https://database.lichess.org/#puzzles (CC0, public domain).
 *
 * Design notes
 * ------------
 * Records are stored essentially as they arrive — raw FEN plus the full move
 * list — and the client derives the playable position with the very same
 * `normalizePuzzle` this script validates with. That is deliberate: there is
 * one implementation of the tricky setup-move logic, so the data can never
 * drift from what the app does with it.
 *
 * Puzzles are sorted by rating and given sequential global indices, so a
 * rating range maps to a contiguous index range, an index maps to a chunk by
 * plain division, and theme indexes are just sorted integer lists.
 */
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Decompress } from 'fzstd';
import { normalizePuzzle } from '../src/engine/puzzle.js';
import type { RawPuzzle } from '../src/engine/types.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

const SOURCE_URL = 'https://database.lichess.org/lichess_db_puzzle.csv.zst';
const CACHE_FILE = join(ROOT, '.cache', 'lichess_db_puzzle.csv.zst');

/** Quality gate. Puzzles below these thresholds are disputed or barely tried. */
const MIN_PLAYS = 50;
const MIN_POPULARITY = 80;

/** Rating bucketing. The dataset effectively spans this range. */
const RATING_FLOOR = 400;
const RATING_CEILING = 3000;
const BUCKET_SIZE = 100;

/** Roughly how many puzzles to keep per bucket. */
const BUCKET_QUOTA = 20_000;
/** Extra reservation per (theme, bucket) so rare themes exist at every level. */
const THEME_FLOOR = 250;

const CHUNK_SIZE = 1000;

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

interface Options {
  limit: number;
  input: string | undefined;
  out: string;
}

function parseArgs(argv: readonly string[]): Options {
  const get = (name: string): string | undefined => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const limit = get('limit');
  return {
    limit: limit ? Number(limit) : Number.POSITIVE_INFINITY,
    input: get('input'),
    out: resolve(ROOT, get('out') ?? 'public/data'),
  };
}

// ---------------------------------------------------------------------------
// Source
// ---------------------------------------------------------------------------

/** Yield raw bytes of the compressed database, downloading it if necessary. */
async function* sourceBytes(input: string | undefined): AsyncGenerator<Uint8Array> {
  const local = input ?? CACHE_FILE;

  if (!input) {
    const { existsSync } = await import('node:fs');
    if (!existsSync(CACHE_FILE)) {
      await mkdir(dirname(CACHE_FILE), { recursive: true });
      process.stderr.write(`Downloading ${SOURCE_URL}\n`);
      const response = await fetch(SOURCE_URL);
      if (!response.ok || !response.body) {
        throw new Error(`Download failed: HTTP ${response.status}`);
      }
      const total = Number(response.headers.get('content-length') ?? 0);
      const partial = `${CACHE_FILE}.partial`;
      const sink = createWriteStream(partial);
      let seen = 0;
      for await (const chunk of response.body as AsyncIterable<Uint8Array>) {
        seen += chunk.length;
        if (!sink.write(chunk)) {
          await new Promise<void>((resolve) => sink.once('drain', () => resolve()));
        }
        if (total) process.stderr.write(`\r  ${((seen / total) * 100).toFixed(1)}%   `);
      }
      await new Promise<void>((r) => sink.end(r));
      process.stderr.write('\n');
      const { rename } = await import('node:fs/promises');
      await rename(partial, CACHE_FILE);
    }
  }

  for await (const chunk of createReadStream(local)) {
    yield chunk as Uint8Array;
  }
}

/** Decompress and split into CSV lines. */
async function* csvLines(input: string | undefined): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let pending = '';
  const queue: string[] = [];

  const stream = new Decompress((data) => {
    pending += decoder.decode(data, { stream: true });
    let nl: number;
    while ((nl = pending.indexOf('\n')) >= 0) {
      queue.push(pending.slice(0, nl));
      pending = pending.slice(nl + 1);
    }
  });

  const raw = /\.csv$/i.test(input ?? '');

  for await (const chunk of sourceBytes(input)) {
    if (raw) {
      pending += decoder.decode(chunk, { stream: true });
      let nl: number;
      while ((nl = pending.indexOf('\n')) >= 0) {
        queue.push(pending.slice(0, nl));
        pending = pending.slice(nl + 1);
      }
    } else {
      stream.push(chunk);
    }
    while (queue.length) yield queue.shift()!;
  }

  if (pending.length) queue.push(pending);
  while (queue.length) yield queue.shift()!;
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

const FIELD_COUNT = 10;

function parseRow(line: string): RawPuzzle | undefined {
  const f = line.split(',');
  if (f.length !== FIELD_COUNT) return undefined;

  const [id, fen, moves, rating, deviation, popularity, plays, themes, gameUrl, openings] = f as [
    string, string, string, string, string, string, string, string, string, string,
  ];

  const numeric = [rating, deviation, popularity, plays].map(Number);
  if (numeric.some(Number.isNaN)) return undefined;
  const [r, rd, pop, plays_] = numeric as [number, number, number, number];

  return {
    id,
    fen,
    moves: moves.split(' ').filter(Boolean),
    rating: r,
    ratingDeviation: rd,
    popularity: pop,
    nbPlays: plays_,
    themes: themes.split(' ').filter(Boolean),
    gameUrl,
    openingTags: openings.trim().split(' ').filter(Boolean),
  };
}

// ---------------------------------------------------------------------------
// Sampling
// ---------------------------------------------------------------------------

/** What we keep in memory per surviving puzzle. */
interface Kept {
  id: string;
  fen: string;
  moves: string;
  rating: number;
  ratingDeviation: number;
  popularity: number;
  nbPlays: number;
  themes: string[];
  openings: string[];
}

const BUCKET_COUNT = Math.ceil((RATING_CEILING - RATING_FLOOR) / BUCKET_SIZE);

/**
 * Ratings outside the expected range do occur — the dataset has a thin tail
 * past 3000 — so the index is clamped as well as the rating.
 */
const bucketOf = (rating: number) =>
  Math.min(
    Math.floor((Math.max(rating, RATING_FLOOR) - RATING_FLOOR) / BUCKET_SIZE),
    BUCKET_COUNT - 1,
  );

/**
 * Reservoir sampling: keeps a uniform random sample of a stream whose length we
 * do not know in advance, in fixed memory.
 */
class Reservoir<T> {
  readonly items: T[] = [];
  private seen = 0;

  constructor(private readonly capacity: number) {}

  offer(item: T): void {
    this.seen++;
    if (this.items.length < this.capacity) {
      this.items.push(item);
      return;
    }
    const j = Math.floor(Math.random() * this.seen);
    if (j < this.capacity) this.items[j] = item;
  }
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

interface Stats {
  read: number;
  malformed: number;
  lowQuality: number;
  illegal: number;
  kept: number;
  illegalExamples: string[];
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const started = Date.now();

  const buckets = Array.from({ length: BUCKET_COUNT }, () => new Reservoir<Kept>(BUCKET_QUOTA));
  const themeBuckets = new Map<string, Reservoir<Kept>>();

  const stats: Stats = {
    read: 0,
    malformed: 0,
    lowQuality: 0,
    illegal: 0,
    kept: 0,
    illegalExamples: [],
  };

  let header = true;
  for await (const line of csvLines(options.input)) {
    if (header) {
      header = false;
      if (line.startsWith('PuzzleId')) continue;
    }
    if (!line) continue;
    if (stats.read >= options.limit) break;
    stats.read++;

    if (stats.read % 250_000 === 0) {
      process.stderr.write(`\r  read ${stats.read.toLocaleString()}, kept ${stats.kept.toLocaleString()}   `);
    }

    const raw = parseRow(line);
    if (!raw) {
      stats.malformed++;
      continue;
    }

    if (raw.nbPlays < MIN_PLAYS || raw.popularity < MIN_POPULARITY) {
      stats.lowQuality++;
      continue;
    }

    // The correctness gate: anything whose recorded line is not legal chess from
    // end to end is dropped rather than shipped to a user.
    const normalized = normalizePuzzle(raw);
    if (normalized.isErr) {
      stats.illegal++;
      if (stats.illegalExamples.length < 10) {
        stats.illegalExamples.push(normalized.error.message);
      }
      continue;
    }

    stats.kept++;
    const kept: Kept = {
      id: raw.id,
      fen: raw.fen,
      moves: raw.moves.join(' '),
      rating: raw.rating,
      ratingDeviation: raw.ratingDeviation,
      popularity: raw.popularity,
      nbPlays: raw.nbPlays,
      themes: raw.themes,
      openings: raw.openingTags,
    };

    const b = bucketOf(raw.rating);
    buckets[b]!.offer(kept);

    // Guarantee every theme is represented at every level, so a custom set of a
    // rare theme at an unusual rating is not empty.
    for (const theme of raw.themes) {
      const key = `${theme}:${b}`;
      let reservoir = themeBuckets.get(key);
      if (!reservoir) {
        reservoir = new Reservoir<Kept>(THEME_FLOOR);
        themeBuckets.set(key, reservoir);
      }
      reservoir.offer(kept);
    }
  }
  process.stderr.write('\n');

  // Merge the rating sample with the theme-coverage sample, deduplicating.
  const byId = new Map<string, Kept>();
  for (const reservoir of buckets) for (const k of reservoir.items) byId.set(k.id, k);
  for (const reservoir of themeBuckets.values()) for (const k of reservoir.items) byId.set(k.id, k);

  const selected = [...byId.values()].sort((a, b) => a.rating - b.rating || (a.id < b.id ? -1 : 1));

  await writeOutput(selected, options.out);
  report(stats, selected, options, Date.now() - started);
}

async function writeOutput(selected: readonly Kept[], out: string): Promise<void> {
  await rm(out, { recursive: true, force: true });
  await mkdir(join(out, 'chunks'), { recursive: true });
  await mkdir(join(out, 'themes'), { recursive: true });
  await mkdir(join(out, 'openings'), { recursive: true });

  // Stable id lists so records can store small integers instead of strings.
  const themeNames = [...new Set(selected.flatMap((k) => k.themes))].sort();
  const openingNames = [...new Set(selected.flatMap((k) => k.openings))].sort();
  const themeId = new Map(themeNames.map((n, i) => [n, i]));
  const openingId = new Map(openingNames.map((n, i) => [n, i]));

  // Chunks, in rating order, so a global index range is a rating range.
  const chunkCount = Math.ceil(selected.length / CHUNK_SIZE);
  for (let c = 0; c < chunkCount; c++) {
    const slice = selected.slice(c * CHUNK_SIZE, (c + 1) * CHUNK_SIZE);
    const records = slice.map((k) => [
      k.id,
      k.fen,
      k.moves,
      k.rating,
      k.ratingDeviation,
      k.popularity,
      k.nbPlays,
      k.themes.map((t) => themeId.get(t)!),
      k.openings.map((o) => openingId.get(o)!),
    ]);
    await writeFile(join(out, 'chunks', `c${c}.json`), JSON.stringify(records));
  }

  // Indexes: sorted global indices, delta-encoded to keep them small.
  const deltaEncode = (indices: readonly number[]): number[] => {
    const deltas: number[] = [];
    let previous = 0;
    for (const i of indices) {
      deltas.push(i - previous);
      previous = i;
    }
    return deltas;
  };

  const collect = (pick: (k: Kept) => readonly string[]) => {
    const map = new Map<string, number[]>();
    selected.forEach((k, i) => {
      for (const name of pick(k)) {
        const list = map.get(name);
        if (list) list.push(i);
        else map.set(name, [i]);
      }
    });
    return map;
  };

  /**
   * Index files are named by numeric id, never by the tag itself.
   *
   * Two Lichess openings differ only in capitalisation
   * (`Kings_Pawn_Game_MacLeod_Attack` vs `..._Macleod_Attack`). Using names as
   * filenames silently loses one of them on case-insensitive filesystems, so
   * the data would differ between a Windows dev machine and a Linux CDN.
   * Numeric ids sidestep the problem entirely, and the client already has the
   * name-to-id mapping from the manifest.
   */
  const themeIndex = collect((k) => k.themes);
  for (const [name, indices] of themeIndex) {
    const file = join(out, 'themes', `${themeId.get(name)!}.json`);
    await writeFile(file, JSON.stringify(deltaEncode(indices)));
  }

  const openingIndex = collect((k) => k.openings);
  for (const [name, indices] of openingIndex) {
    const file = join(out, 'openings', `${openingId.get(name)!}.json`);
    await writeFile(file, JSON.stringify(deltaEncode(indices)));
  }

  // Bucket offsets let the client turn a rating band into an index range.
  // `selected` is sorted by rating, so one walk covers every bucket. The first
  // bucket absorbs anything below the floor and the last anything above, which
  // matches how `bucketOf` clamps during sampling — otherwise those puzzles
  // would sit in chunks that no rating band can reach.
  const bucketOffsets: { min: number; start: number; count: number }[] = [];
  let cursor = 0;
  for (let b = 0; b < BUCKET_COUNT; b++) {
    const min = RATING_FLOOR + b * BUCKET_SIZE;
    const isLast = b === BUCKET_COUNT - 1;
    const start = cursor;
    while (cursor < selected.length && (isLast || selected[cursor]!.rating < min + BUCKET_SIZE)) {
      cursor++;
    }
    if (cursor > start) bucketOffsets.push({ min, start, count: cursor - start });
  }

  const manifest = {
    version: new Date().toISOString().slice(0, 10),
    generated: new Date().toISOString(),
    source: SOURCE_URL,
    license: 'CC0-1.0',
    count: selected.length,
    chunkSize: CHUNK_SIZE,
    chunks: chunkCount,
    themes: themeNames,
    openings: openingNames,
    buckets: bucketOffsets,
    themeCounts: Object.fromEntries([...themeIndex].map(([n, l]) => [n, l.length])),
    openingCounts: Object.fromEntries([...openingIndex].map(([n, l]) => [n, l.length])),
  };
  await writeFile(join(out, 'manifest.json'), JSON.stringify(manifest, null, 1));

  await verifyOutput(out, manifest, selected.length);
}

/**
 * Cheap post-write invariants. These exist because a silent mismatch between
 * the manifest and what actually landed on disk is exactly the kind of bug that
 * only shows up as a 404 in production.
 */
async function verifyOutput(
  out: string,
  manifest: { chunks: number; themes: string[]; openings: string[] },
  total: number,
): Promise<void> {
  const { readdir } = await import('node:fs/promises');

  const check = async (dir: string, expected: number, label: string) => {
    const actual = (await readdir(join(out, dir))).length;
    if (actual !== expected) {
      throw new Error(`${label}: manifest declares ${expected} but ${actual} files were written`);
    }
  };

  await check('chunks', manifest.chunks, 'chunks');
  await check('themes', manifest.themes.length, 'theme indexes');
  await check('openings', manifest.openings.length, 'opening indexes');

  const expectedChunks = Math.ceil(total / CHUNK_SIZE);
  if (manifest.chunks !== expectedChunks) {
    throw new Error(`chunk count ${manifest.chunks} does not match ${total} puzzles`);
  }
}

function report(stats: Stats, selected: readonly Kept[], options: Options, ms: number): void {
  const pct = (n: number) => `${((n / Math.max(stats.read, 1)) * 100).toFixed(2)}%`;
  const lines = [
    '',
    'Puzzle build report',
    '===================',
    `rows read          ${stats.read.toLocaleString()}`,
    `  malformed        ${stats.malformed.toLocaleString()} (${pct(stats.malformed)})`,
    `  below quality    ${stats.lowQuality.toLocaleString()} (${pct(stats.lowQuality)})  [plays<${MIN_PLAYS} or popularity<${MIN_POPULARITY}]`,
    `  illegal line     ${stats.illegal.toLocaleString()} (${pct(stats.illegal)})  [dropped by the legality gate]`,
    `  passed           ${stats.kept.toLocaleString()} (${pct(stats.kept)})`,
    '',
    `sampled to         ${selected.length.toLocaleString()} puzzles`,
    `written to         ${options.out}`,
    `took               ${(ms / 1000).toFixed(1)}s`,
  ];
  if (stats.illegalExamples.length) {
    lines.push('', 'first illegal rows:', ...stats.illegalExamples.map((e) => `  ${e}`));
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}

await main();
