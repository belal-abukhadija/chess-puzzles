import { DEFAULT_PIECE_SET, isPieceSet } from '@/board/pieceSets';

/**
 * User preferences.
 *
 * Stored in localStorage behind a typed module so the move to IndexedDB later
 * touches this file only. Everything is applied as a `data-*` attribute on
 * <html>, which means themes are pure CSS and switching one costs no re-render.
 */

export const BOARD_THEMES = [
  { id: 'green', name: 'Green' },
  { id: 'wood', name: 'Wood' },
  { id: 'slate', name: 'Slate' },
  { id: 'ink', name: 'Ink' },
  { id: 'sand', name: 'Sand' },
] as const;

export const MOTION_LEVELS = [
  { id: 'full', name: 'Full' },
  { id: 'fast', name: 'Fast' },
  { id: 'none', name: 'Off' },
] as const;

export interface Settings {
  theme: 'dark' | 'light';
  board: string;
  pieces: string;
  motion: string;
  coordinates: boolean;
  sound: boolean;
  autoAdvance: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  board: 'green',
  pieces: DEFAULT_PIECE_SET,
  motion: 'full',
  coordinates: true,
  sound: false,
  autoAdvance: false,
};

const STORAGE_KEY = 'zugzwang.settings';

const isOneOf = (values: readonly { id: string }[], value: unknown): value is string =>
  typeof value === 'string' && values.some((v) => v.id === value);

/**
 * Read stored settings, ignoring anything unrecognised.
 *
 * Values are validated rather than trusted: a stale key from an older build,
 * or a hand-edited entry, must not put the UI into a state with no styling.
 */
export function loadSettings(): Settings {
  const settings = { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return settings;
    const stored = JSON.parse(raw) as Partial<Record<keyof Settings, unknown>>;

    if (stored.theme === 'dark' || stored.theme === 'light') settings.theme = stored.theme;
    if (isOneOf(BOARD_THEMES, stored.board)) settings.board = stored.board;
    if (typeof stored.pieces === 'string' && isPieceSet(stored.pieces)) {
      settings.pieces = stored.pieces;
    }
    if (isOneOf(MOTION_LEVELS, stored.motion)) settings.motion = stored.motion;
    if (typeof stored.coordinates === 'boolean') settings.coordinates = stored.coordinates;
    if (typeof stored.sound === 'boolean') settings.sound = stored.sound;
    if (typeof stored.autoAdvance === 'boolean') settings.autoAdvance = stored.autoAdvance;
  } catch {
    // Private browsing or a corrupt entry: defaults are a fine answer.
  }
  return settings;
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage being unavailable must never break solving.
  }
}

/** Push settings onto <html> so CSS can react to them. */
export function applySettings(settings: Settings): void {
  const root = document.documentElement;
  root.dataset['theme'] = settings.theme;
  root.dataset['board'] = settings.board;
  root.dataset['pieces'] = settings.pieces;
  root.dataset['motion'] = settings.motion;
  root.dataset['coords'] = settings.coordinates ? 'on' : 'off';
}
