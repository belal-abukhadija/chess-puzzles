import { Training } from '@/modes/training/Training';
import { ThemeToggle } from './ThemeToggle';
import './app.css';

export function App() {
  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to puzzle
      </a>

      <header className="masthead">
        <a className="wordmark" href="/" aria-label="Zugzwang, home">
          {/*
            The name is a chess term for the position where every legal move
            makes things worse. The mark keeps the Latin spelling in both
            languages: transliterating it into Arabic produces something long
            and unpronounceable, and brand names are conventionally left in
            their own script.
          */}
          zugzwang
          <span className="wordmark__mark" aria-hidden="true" />
        </a>

        <div className="masthead__actions">
          <ThemeToggle />
        </div>
      </header>

      <Training />

      <footer className="colophon">
        <p>
          Puzzles from the{' '}
          <a href="https://database.lichess.org/" rel="noreferrer noopener" target="_blank">
            Lichess open database
          </a>
          , public domain. No account, no ads, no tracking.
        </p>
      </footer>
    </div>
  );
}
