import { test, expect } from '@playwright/test';

test.describe('Game 006: Chess', () => {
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
    const card = page.locator('.game-card[data-game-id="006"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Chess|שחמט/);
    await expect(page.locator('.chess-sq')).toHaveCount(64);
    await expect(page.locator('[data-square="e1"]')).toHaveAttribute('data-piece', 'wK');

    await page.goto('./games/006-chess/index.html');
    await expect(page.locator('.chess-sq')).toHaveCount(64);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('plays Fool’s Mate checkmate in 2-player mode, updates score, locks board, and restarts', async ({ page }) => {
    await page.goto('./games/006-chess/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // 1. f3 e5 2. g4 Qh4#
    const seq = [
      ['f2', 'f3'],
      ['e7', 'e5'],
      ['g2', 'g4'],
      ['d8', 'h4'],
    ];
    for (const [from, to] of seq) {
      await page.locator(`[data-square="${from}"]`).click();
      await expect(page.locator(`[data-square="${to}"]`)).toHaveAttribute('data-legal-dest', 'true');
      await page.locator(`[data-square="${to}"]`).click();
    }

    await expect(page.locator('#game-status')).toHaveAttribute('data-game-status', 'checkmate');
    await expect(page.locator('#score-b-val')).toHaveText('1');
    await expect(page.locator('#moves-list')).toContainText('Qh4#');

    // Restart restores starting position
    await page.locator('#restart-btn').click();
    await expect(page.locator('#game-status')).toHaveAttribute('data-game-status', 'playing');
    await expect(page.locator('[data-square="d8"]')).toHaveAttribute('data-piece', 'bQ');
  });

  test('vs computer makes legal AI move and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/006-chess/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('easy');

    // Play 1. e4
    await page.locator('[data-square="e2"]').click();
    await page.locator('[data-square="e4"]').click();
    await expect(page.locator('[data-square="e4"]')).toHaveAttribute('data-piece', 'wP');

    // Wait for Black AI move to appear in move history (first <li> has two moves separated by spaces)
    await expect(page.locator('#moves-list li').first()).toContainText(/e4\s+\S+/);

    // Restart, play e2-e4, immediately restart before AI timer fires
    await page.locator('#restart-btn').click();
    await page.locator('[data-square="e2"]').click();
    await page.locator('[data-square="e4"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    await expect(page.locator('[data-square="e2"]')).toHaveAttribute('data-piece', 'wP');
    await expect(page.locator('[data-square="e4"]')).toHaveAttribute('data-piece', '');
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
    await page.goto('./games/006-chess/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('שחמט');

    const boardDir = await page.locator('#chess-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Keyboard move e2 -> e4
    await page.locator('[data-square="e2"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-square="e4"]')).toHaveAttribute('data-piece', 'wP');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
