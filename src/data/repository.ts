import { normalizePuzzle } from '@/engine/puzzle';
import type { Puzzle, RawPuzzle } from '@/engine/types';
import type { Manifest, PuzzleRecord } from './types';

const BASE = `${import.meta.env.BASE_URL}data`;

/** Chunks are ~120 KB each; a handful covers a long session. */
const MAX_CACHED_CHUNKS = 24;

let manifestPromise: Promise<Manifest> | undefined;
const chunkCache = new Map<number, Promise<readonly PuzzleRecord[]>>();
const themeCache = new Map<number, Promise<readonly number[]>>();

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to load ${url}: HTTP ${response.status}`);
  return (await response.json()) as T;
}

/**
 * Cache a request, but only while it is pending or fulfilled.
 *
 * A rejected promise left in the cache is permanent: every later call gets the
 * same failure back, so one dropped connection would brick the app for the
 * rest of the session. Dropping the entry on rejection makes a retry a retry.
 */
function cached<K, T>(store: Map<K, Promise<T>>, key: K, fetcher: () => Promise<T>): Promise<T> {
  let entry = store.get(key);
  if (!entry) {
    entry = fetcher();
    store.set(key, entry);
    entry.catch(() => {
      if (store.get(key) === entry) store.delete(key);
    });
  }
  return entry;
}

export function loadManifest(): Promise<Manifest> {
  if (!manifestPromise) {
    const pending = getJson<Manifest>(`${BASE}/manifest.json`);
    manifestPromise = pending;
    pending.catch(() => {
      if (manifestPromise === pending) manifestPromise = undefined;
    });
  }
  return manifestPromise;
}

function loadChunk(index: number): Promise<readonly PuzzleRecord[]> {
  const chunk = cached(chunkCache, index, () =>
    getJson<PuzzleRecord[]>(`${BASE}/chunks/c${index}.json`),
  );
  // Plain FIFO eviction. Insertion order is roughly access order here, and
  // an exact LRU is not worth the bookkeeping for two dozen entries.
  if (chunkCache.size > MAX_CACHED_CHUNKS) {
    const oldest = chunkCache.keys().next();
    if (!oldest.done && oldest.value !== index) chunkCache.delete(oldest.value);
  }
  return chunk;
}

/**
 * Theme indexes are delta-encoded ascending global indices. Decoding once and
 * caching keeps custom-set filtering cheap.
 */
export async function loadThemeIndex(themeId: number): Promise<readonly number[]> {
  return cached(themeCache, themeId, () =>
    getJson<number[]>(`${BASE}/themes/${themeId}.json`).then((deltas) => {
      const out: number[] = [];
      let running = 0;
      for (const d of deltas) {
        running += d;
        out.push(running);
      }
      return out;
    }),
  );
}

export async function loadOpeningIndex(openingId: number): Promise<readonly number[]> {
  const deltas = await getJson<number[]>(`${BASE}/openings/${openingId}.json`);
  const out: number[] = [];
  let running = 0;
  for (const d of deltas) {
    running += d;
    out.push(running);
  }
  return out;
}

function toRaw(record: PuzzleRecord, manifest: Manifest): RawPuzzle {
  const [id, fen, moves, rating, ratingDeviation, popularity, nbPlays, themes, openings] = record;
  return {
    id,
    fen,
    moves: moves.split(' '),
    rating,
    ratingDeviation,
    popularity,
    nbPlays,
    themes: themes.map((t) => manifest.themes[t] ?? String(t)),
    gameUrl: '',
    openingTags: openings.map((o) => manifest.openings[o] ?? String(o)),
  };
}

/** Fetch and normalize the puzzle at a global index. */
export async function loadPuzzle(globalIndex: number): Promise<Puzzle> {
  const manifest = await loadManifest();
  const chunkIndex = Math.floor(globalIndex / manifest.chunkSize);
  const offset = globalIndex % manifest.chunkSize;

  const chunk = await loadChunk(chunkIndex);
  const record = chunk[offset];
  if (!record) throw new Error(`No puzzle at index ${globalIndex}`);

  const normalized = normalizePuzzle(toRaw(record, manifest));
  if (normalized.isErr) throw normalized.error;
  return normalized.value;
}

/** Summary of a puzzle without paying to normalize it. */
export async function peekRating(globalIndex: number): Promise<number | undefined> {
  const manifest = await loadManifest();
  const chunk = await loadChunk(Math.floor(globalIndex / manifest.chunkSize));
  return chunk[globalIndex % manifest.chunkSize]?.[3];
}

/**
 * Global index range covering a rating band.
 *
 * Buckets are contiguous and sorted by rating, so a band is a slice.
 */
export function indexRangeForRating(
  manifest: Manifest,
  min: number,
  max: number,
): { start: number; end: number } {
  let start = manifest.count;
  let end = 0;
  for (const bucket of manifest.buckets) {
    const bucketMax = bucket.min + 100;
    if (bucketMax <= min || bucket.min > max) continue;
    start = Math.min(start, bucket.start);
    end = Math.max(end, bucket.start + bucket.count);
  }
  return start <= end ? { start, end } : { start: 0, end: manifest.count };
}

/** Clear caches. Used when the dataset version changes. */
export function resetCaches(): void {
  manifestPromise = undefined;
  chunkCache.clear();
  themeCache.clear();
}
