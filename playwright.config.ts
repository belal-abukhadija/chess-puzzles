import { defineConfig, devices } from '@playwright/test';

/** Not Vite's default 5173: that port is popular and collisions are silent. */
const PORT = Number(process.env['PORT'] ?? 5273);
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  // shots.spec.ts captures screenshots for review rather than asserting
  // anything, so it stays out of the normal run. Opt in with:
  //   SHOTS=1 npx playwright test shots
  ...(process.env['SHOTS'] ? {} : { testIgnore: '**/shots.spec.ts' }),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // `--strictPort` matters: without it Vite hops to the next free port,
    // and `reuseExistingServer` would then point every test at whatever
    // unrelated dev server happens to hold this one. Failing to start is a
    // far better outcome than a suite that silently tests someone else's app.
    command: `npm run dev -- --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
