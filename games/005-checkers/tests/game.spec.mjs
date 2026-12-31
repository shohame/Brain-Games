import { test, expect } from '@playwright/test';

test.describe('Game 005: Checkers', () => {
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
    const card = page.locator('.game-card[data-game-id="005"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Checkers|דמקה/);
    await expect(page.locator('.chk-sq')).toHaveCount(64);
    await expect(page.locator('#pieces-b')).toContainText('12');
    await expect(page.locator('#pieces-w')).toContainText('12');

    await page.goto('./games/005-checkers/index.html');
    await expect(page.locator('.chk-sq')).toHaveCount(64);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('supports local 2-player moves, mandatory capture, piece count updates, and restart', async ({ page }) => {
    await page.goto('./games/005-checkers/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // Move 1 (B): (5,2) -> (4,3)
    await page.locator('[data-row="5"][data-col="2"]').click();
    await expect(page.locator('[data-row="4"][data-col="3"]')).toHaveAttribute('data-legal-dest', 'true');
    await page.locator('[data-row="4"][data-col="3"]').click();
    await expect(page.locator('[data-row="4"][data-col="3"]')).toHaveAttribute('data-piece', 'B');

    // Move 2 (W): (2,5) -> (3,4) — sets up mandatory capture for B: (4,3) jumps (3,4) to (2,5)
    await page.locator('[data-row="2"][data-col="5"]').click();
    await page.locator('[data-row="3"][data-col="4"]').click();
    await expect(page.locator('[data-row="3"][data-col="4"]')).toHaveAttribute('data-piece', 'W');

    // Non-capturing B piece (5,0) cannot be selected while mandatory jump exists
    await page.locator('[data-row="5"][data-col="0"]').click();
    await expect(page.locator('[data-row="5"][data-col="0"]')).not.toHaveClass(/chk-sq--selected/);

    // Execute mandatory capture: (4,3) -> (2,5)
    await page.locator('[data-row="4"][data-col="3"]').click();
    await page.locator('[data-row="2"][data-col="5"]').click();
    await expect(page.locator('[data-row="3"][data-col="4"]')).toHaveAttribute('data-piece', '');
    await expect(page.locator('#pieces-w')).toContainText('11');

    // Restart restores 12 vs 12
    await page.locator('#restart-btn').click();
    await expect(page.locator('#pieces-b')).toContainText('12');
    await expect(page.locator('#pieces-w')).toContainText('12');
  });

  test('vs computer replies legally and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/005-checkers/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');

    // Make opening B move (5,0) -> (4,1)
    await page.locator('[data-row="5"][data-col="0"]').click();
    await page.locator('[data-row="4"][data-col="1"]').click();

    // Wait for AI (W) to advance a piece from row 2 to row 3
    await expect(page.locator('.chk-sq[data-row="3"][data-piece="W"]')).toHaveCount(1);

    // Restart, make move, and restart immediately before AI timer fires
    await page.locator('#restart-btn').click();
    await page.locator('[data-row="5"][data-col="2"]').click();
    await page.locator('[data-row="4"][data-col="3"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    await expect(page.locator('.chk-sq[data-row="3"][data-piece="W"]')).toHaveCount(0);
    await expect(page.locator('[data-row="5"][data-col="2"]')).toHaveAttribute('data-piece', 'B');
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
    await page.goto('./games/005-checkers/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('דמקה');

    const boardDir = await page.locator('#chk-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Keyboard select (5,0) and move to (4,1)
    await page.locator('[data-row="5"][data-col="0"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-row="4"][data-col="1"]')).toHaveAttribute('data-piece', 'B');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
