import { test } from '@playwright/test';

/**
 * Captures the screens for visual review. Not an assertion suite — run it with
 *   npx playwright test shots --update-snapshots
 * and look at the output.
 */

const OUT = process.env['SHOT_DIR'] ?? 'shots';

const setTheme = (theme: 'dark' | 'light') => `
  localStorage.setItem('zugzwang.settings', JSON.stringify({
    theme: '${theme}', board: 'green', pieces: 'staunton',
    motion: 'none', coordinates: true, sound: false, autoAdvance: false
  }));
`;

test.describe('shots', () => {
  test('desktop dark', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.evaluate(setTheme('dark'));
    await page.goto('/?p=400');
    await page.getByTestId('status').waitFor();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/01-desktop-dark.png` });
  });

  test('desktop light', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.evaluate(setTheme('light'));
    await page.goto('/?p=400');
    await page.getByTestId('status').waitFor();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/02-desktop-light.png` });
  });

  test('mobile dark', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.evaluate(setTheme('dark'));
    await page.goto('/?p=400');
    await page.getByTestId('status').waitFor();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/03-mobile-dark.png` });
  });

  test('settings sheet', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.evaluate(setTheme('dark'));
    await page.goto('/?p=400');
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/04-settings.png` });
  });

  test('solved state', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.evaluate(setTheme('dark'));
    await page.goto('/?p=400');
    await page.getByTestId('status').waitFor();
    await page.getByRole('button', { name: 'Solution' }).first().click();
    await page.getByTestId('status').and(page.locator('[data-phase="failed"]')).waitFor({
      timeout: 15_000,
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/05-solved.png` });
  });

  test('piece contact sheet', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 1500 });
    await page.goto('/pieces');
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/06-pieces.png`, fullPage: true });
  });
});
