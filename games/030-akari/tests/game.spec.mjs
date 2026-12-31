import { test, expect } from '@playwright/test';

test.describe('Game 030: Akari (Light Up)', () => {
  test('opens from homepage catalog and directly without console or network errors', async ({ page }) => {
    const consoleErrors = [];
    const pageErrors = [];
    const failedResponses = [];

    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('/assets/images/')) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto('./');
    const card = page.locator('.game-card[data-game-id="030"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Akari|אקארי/);
    await expect(page.locator('.ak-cell')).toHaveCount(25);

    await page.goto('./games/030-akari/index.html');
    await expect(page.locator('.ak-cell')).toHaveCount(25);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('places lamps, toggles cross-out marks, uses hint and undo, switches difficulty, and restarts', async ({ page }) => {
    await page.goto('./games/030-akari/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const firstWhite = page.locator('.ak-cell[data-wall="false"]').first();
    const r = await firstWhite.getAttribute('data-row');
    const c = await firstWhite.getAttribute('data-col');
    const cell = page.locator(`.ak-cell[data-row="${r}"][data-col="${c}"]`);

    // Place lamp (mark = 1, lit = true)
    await cell.click();
    await expect(cell).toHaveAttribute('data-mark', '1');
    await expect(cell).toHaveAttribute('data-lit', 'true');

    // Undo restores empty (0)
    await page.locator('#undo-btn').click();
    await expect(cell).toHaveAttribute('data-mark', '0');

    // Cross tool marks no-lamp (2)
    await page.locator('#tool-cross-btn').click();
    await cell.click();
    await expect(cell).toHaveAttribute('data-mark', '2');

    // Hint increments counter
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');

    // Restart clears marks and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('0');
    await expect(cell).toHaveAttribute('data-mark', '0');

    // Switch difficulty to medium (7x7 -> 49 cells)
    await page.locator('#difficulty-select').selectOption('medium');
    await expect(page.locator('.ak-cell')).toHaveCount(49);
  });

  test('supports keyboard input, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/030-akari/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('אקארי');

    const boardDir = await page.locator('#ak-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    const firstWhite = page.locator('.ak-cell[data-wall="false"]').first();
    const r = await firstWhite.getAttribute('data-row');
    const c = await firstWhite.getAttribute('data-col');
    const cell = page.locator(`.ak-cell[data-row="${r}"][data-col="${c}"]`);

    await cell.focus();
    await page.keyboard.press('Enter');
    await expect(cell).toHaveAttribute('data-mark', '1');
    await page.keyboard.press('x');
    await expect(cell).toHaveAttribute('data-mark', '2');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
