# Chess Puzzles

A free chess puzzle trainer. No registration, no payment, no tracking.

Everything runs in your browser. There is no server — puzzles are static files on a CDN, your
rating and history live in your own browser's storage, and the whole thing works offline.

## Status

Early development. See `PROGRESS.md` for what's built.

## Development

```bash
npm install
npm run data:build   # downloads + processes the Lichess puzzle database (one-time, ~220 MB)
npm run dev
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests (engine correctness lives here) |
| `npm run typecheck` | TypeScript, no emit |
| `npm run lint` | ESLint |
| `npm run e2e` | Playwright end-to-end tests |
| `npm run build` | Production build to `dist/` |

## Architecture

Static single-page app. No backend of any kind.

```
scripts/build-puzzles.ts   Build-time pipeline: Lichess CSV -> sharded JSON on the CDN
src/engine/                Pure chess + rating logic. No React, no DOM, no network.
src/data/                  Fetches and caches puzzle shards
src/db/                    IndexedDB (Dexie): profile, rating, history, settings
src/board/                 Chessground wrapper
src/modes/                 Training, Daily, Custom sets, Storm, Streak, Racer
```

`src/engine/` is deliberately isolated and is where the correctness guarantees are tested. ESLint
enforces that it imports nothing from React, the DOM, or the network.

## Puzzle data

Puzzles come from the [Lichess open database](https://database.lichess.org/), released under
**CC0** (public domain). Every puzzle there is Stockfish-verified and additionally validated by
millions of human solve attempts, which is why this project uses it rather than generating puzzles.

We further filter for quality (minimum play count and community popularity score) and drop any
puzzle whose solution does not replay as fully legal.

Lichess asks for nothing in return, but they deserve the credit anyway.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).

This project uses [chessground](https://github.com/lichess-org/chessground) and
[chessops](https://github.com/niklasf/chessops), both GPL-3.0, which is why the whole project is
GPL. Piece sets are GPL-2.0 / CC-BY-SA and are credited in-app.
