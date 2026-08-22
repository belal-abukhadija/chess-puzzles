import { useEffect, useRef } from 'react';
import { PiecePreview } from '@/board/PiecePreview';
import { PIECE_SETS } from '@/board/pieceSets';
import { BOARD_THEMES, MOTION_LEVELS } from '@/store/settings';
import type { Settings } from '@/store/settings';
import { Chip, Segmented, Toggle } from './primitives';
import './settings-sheet.css';

const SHORTCUTS: readonly [readonly string[], string][] = [
  [['←', '→'], 'Step through the moves'],
  [['Home', 'End'], 'Jump to the start or the live position'],
  [['H'], 'Hint'],
  [['N'], 'Next puzzle'],
  [['F'], 'Flip the board'],
  [['Esc'], 'Close this sheet'],
];

export interface SettingsSheetProps {
  settings: Settings;
  update: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  onClose: () => void;
}

/**
 * Appearance and behaviour, as a sheet.
 *
 * A sheet rather than a dialog because on a phone it rises into the thumb zone,
 * and on a desktop it reads as a side panel — one component, both shapes.
 */
export function SettingsSheet({ settings, update, onClose }: SettingsSheetProps) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label="Settings">
      <button type="button" className="sheet__scrim" aria-label="Close settings" onClick={onClose} />
      <div className="sheet__panel" ref={panel} tabIndex={-1}>
        <header className="sheet__head">
          <h2>Settings</h2>
          <button type="button" className="sheet__close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>

        <div className="sheet__body">
          <section className="sheet__group">
            <h3>Pieces</h3>
            <div className="sheet__pieces">
              {PIECE_SETS.map((set) => (
                <button
                  key={set.id}
                  type="button"
                  className="piece-option"
                  aria-pressed={settings.pieces === set.id}
                  onClick={() => update('pieces', set.id)}
                >
                  <span className="piece-option__preview">
                    {/* King and queen: the two pieces most likely to carry a cross. */}
                    <span className="piece-option__square">
                      <PiecePreview set={set.id} role="king" color="white" />
                    </span>
                    <span className="piece-option__square">
                      <PiecePreview set={set.id} role="queen" color="black" />
                    </span>
                  </span>
                  <span className="piece-option__name">
                    {set.name}
                    {!set.crossFree && <Chip tone="bad">has a cross</Chip>}
                  </span>
                  <span className="piece-option__desc">{set.description}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="sheet__group">
            <h3>Board</h3>
            <div className="sheet__boards">
              {BOARD_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className="board-option"
                  aria-pressed={settings.board === theme.id}
                  onClick={() => update('board', theme.id)}
                >
                  <span className="board-option__swatch" data-board={theme.id} aria-hidden="true" />
                  <span>{theme.name}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="sheet__group">
            <h3>Appearance</h3>
            <Segmented
              label="Colour theme"
              value={settings.theme}
              onChange={(value) => update('theme', value)}
              options={[
                { value: 'dark', label: 'Dark' },
                { value: 'light', label: 'Light' },
              ]}
            />
            <Segmented
              label="Animation"
              value={settings.motion}
              onChange={(value) => update('motion', value)}
              options={MOTION_LEVELS.map((m) => ({ value: m.id, label: m.name }))}
            />
          </section>

          <section className="sheet__group">
            <h3>Keyboard</h3>
            {/* The shortcuts exist either way; without this nobody finds them. */}
            <dl className="shortcuts">
              {SHORTCUTS.map(([keys, what]) => (
                <div className="shortcuts__row" key={what}>
                  <dt>
                    {keys.map((key) => (
                      <kbd key={key}>{key}</kbd>
                    ))}
                  </dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="sheet__group">
            <h3>Play</h3>
            <Toggle
              label="Board coordinates"
              checked={settings.coordinates}
              onChange={(value) => update('coordinates', value)}
            />
            <Toggle
              label="Move sounds"
              checked={settings.sound}
              onChange={(value) => update('sound', value)}
            />
            <Toggle
              label="Go to the next puzzle automatically"
              checked={settings.autoAdvance}
              onChange={(value) => update('autoAdvance', value)}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
