import { test, expect } from '@playwright/test';

test.describe('Game 027: Hashiwokakero', () => {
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
    const card = page.locator('.game-card[data-game-id="027"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Hashiwokakero|גשרים/);
    await expect(page.locator('.hw-island').first()).toBeVisible();
    const islandCount = await page.locator('.hw-island').count();
    expect(islandCount).toBeGreaterThanOrEqual(6);

    await page.goto('./games/027-hashiwokakero/index.html');
    await expect(page.locator('.hw-island').first()).toBeVisible();
    expect(await page.locator('.hw-island').count()).toBeGreaterThanOrEqual(6);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('cycles bridges via islands and corridors, uses hint and undo, switches difficulty, and restarts', async ({ page }) => {
    await page.goto('./games/027-hashiwokakero/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    // Click first corridor to cycle 0 -> 1 -> 2 bridges (dispatch directly on SVG line so crossing corridors cannot intercept midpoint)
    const firstCorridor = page.locator('.hw-corridor-hit[data-edge="0"]');
    await firstCorridor.dispatchEvent('click');
    await expect(page.locator('.hw-corridor-hit[data-edge="0"]')).toHaveAttribute('data-bridges', '1');
    await page.locator('.hw-corridor-hit[data-edge="0"]').dispatchEvent('click');
    await expect(page.locator('.hw-corridor-hit[data-edge="0"]')).toHaveAttribute('data-bridges', '2');

    // Undo returns to 1 bridge
    await page.locator('#undo-btn').click();
    await expect(page.locator('.hw-corridor-hit[data-edge="0"]')).toHaveAttribute('data-bridges', '1');

    // Hint increments counter
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');

    // Restart clears all bridges and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('0');
    await expect(page.locator('.hw-bridge-line')).toHaveCount(0);

    // Switch difficulty to medium (more islands)
    const easyIslands = await page.locator('.hw-island').count();
    await page.locator('#difficulty-select').selectOption('medium');
    const medIslands = await page.locator('.hw-island').count();
    expect(medIslands).toBeGreaterThan(easyIslands);
  });

  test('supports island selection, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/027-hashiwokakero/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('גשרים');

    const boardDir = await page.locator('#hw-board-wrap').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Select island 0 via keyboard Enter, then click a highlighted neighbor island to build a bridge!
    await page.locator('.hw-island[data-island="0"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.hw-island[data-island="0"]')).toHaveClass(/hw-island--selected/);
    const neighbor = page.locator('.hw-island--target').first();
    await neighbor.click();
    await expect(page.locator('.hw-bridge-line')).toHaveCount(1);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
