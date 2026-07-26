import { useState } from 'react';
import { Training } from '@/modes/training/Training';
import { PiecesReview } from '@/routes/PiecesReview';
import { useSettings } from '@/store/useSettings';
import { IconButton } from './primitives';
import { SettingsSheet } from './SettingsSheet';
import './app.css';

export function App() {
  const { settings, update } = useSettings();
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Full routing arrives with the other modes; until then a path check keeps
  // the piece review reachable without pulling in a router.
  if (window.location.pathname === '/pieces') return <PiecesReview />;

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to puzzle
      </a>

      <header className="masthead">
        <a className="wordmark" href="/" aria-label="Zugzwang, home">
          {/*
            The name is the chess term for a position where every legal move
            makes things worse. The mark stays in Latin script in both
            languages: transliterating it into Arabic produces something long
            and unpronounceable, and brand names conventionally keep their own
            script.
          */}
          zugzwang
          <span className="wordmark__mark" aria-hidden="true" />
        </a>

        <nav className="masthead__nav" aria-label="Modes">
          <span className="masthead__tab" aria-current="page">
            Train
          </span>
        </nav>

        <div className="masthead__actions">
          <IconButton
            label="Settings"
            onClick={() => setSettingsOpen(true)}
            aria-expanded={settingsOpen}
          >
            ⚙
          </IconButton>
        </div>
      </header>

      <Training settings={settings} />

      {settingsOpen && (
        <SettingsSheet
          settings={settings}
          update={update}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
