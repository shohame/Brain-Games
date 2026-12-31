import { test, expect } from '@playwright/test';

test.describe('Game 007: Reversi', () => {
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
    const card = page.locator('.game-card[data-game-id="007"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Reversi|רברסי/);
    await expect(page.locator('.rev-cell')).toHaveCount(64);
    await expect(page.locator('#discs-b')).toContainText('2');
    await expect(page.locator('#discs-w')).toContainText('2');

    await page.goto('./games/007-reversi/index.html');
    await expect(page.locator('.rev-cell')).toHaveCount(64);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('flips flanked discs in 2-player mode, rejects non-flanking squares, and restarts', async ({ page }) => {
    await page.goto('./games/007-reversi/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // Non-flanking square (0,0) does nothing
    await page.locator('[data-row="0"][data-col="0"]').click();
    await expect(page.locator('[data-row="0"][data-col="0"]')).toHaveAttribute('data-disc', '');

    // Legal move (2,3) by Dark flips (3,3) -> 4 Dark vs 1 Light
    await expect(page.locator('[data-row="2"][data-col="3"]')).toHaveAttribute('data-legal', 'true');
    await page.locator('[data-row="2"][data-col="3"]').click();
    await expect(page.locator('[data-row="2"][data-col="3"]')).toHaveAttribute('data-disc', 'B');
    await expect(page.locator('[data-row="3"][data-col="3"]')).toHaveAttribute('data-disc', 'B');
    await expect(page.locator('#discs-b')).toContainText('4');
    await expect(page.locator('#discs-w')).toContainText('1');

    // Light replies (2,2) flipping (3,3) back to W -> 3 Dark vs 3 Light
    await page.locator('[data-row="2"][data-col="2"]').click();
    await expect(page.locator('#discs-b')).toContainText('3');
    await expect(page.locator('#discs-w')).toContainText('3');

    // Restart returns to 2 vs 2
    await page.locator('#restart-btn').click();
    await expect(page.locator('#discs-b')).toContainText('2');
    await expect(page.locator('#discs-w')).toContainText('2');
  });

  test('vs computer makes legal AI move and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/007-reversi/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');

    // Human (B) plays (2,3) -> 4 B vs 1 W, then AI (W) plays -> 3 B vs 3 W (6 discs total)
    await page.locator('[data-row="2"][data-col="3"]').click();
    await expect(page.locator('#discs-w')).toContainText('3');
    await expect(page.locator('#discs-b')).toContainText('3');

    // Restart, play (2,3), immediately restart before AI timer fires
    await page.locator('#restart-btn').click();
    await page.locator('[data-row="2"][data-col="3"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    await expect(page.locator('#discs-b')).toContainText('2');
    await expect(page.locator('#discs-w')).toContainText('2');
  });

  test('supports keyboard navigation, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/007-reversi/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('רברסי');

    const boardDir = await page.locator('#rev-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Keyboard navigate from (2,2) -> Right -> (2,3) -> Enter
    await page.locator('[data-row="2"][data-col="2"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-row="2"][data-col="3"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-row="2"][data-col="3"]')).toHaveAttribute('data-disc', 'B');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
