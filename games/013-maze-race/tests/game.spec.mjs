import { test, expect } from '@playwright/test';

test.describe('Game 013: Maze Race', () => {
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
    const card = page.locator('.game-card[data-game-id="013"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Maze Race|מירוץ מבוך/);
    await expect(page.locator('.mr-cell')).toHaveCount(81);
    await expect(page.locator('[data-row="8"][data-col="4"]')).toHaveAttribute('data-pawn', 'P1');
    await expect(page.locator('[data-row="0"][data-col="4"]')).toHaveAttribute('data-pawn', 'P2');

    await page.goto('./games/013-maze-race/index.html');
    await expect(page.locator('.mr-cell')).toHaveCount(81);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('moves pawns, places a wall that blocks movement, updates wall counts, and restarts', async ({ page }) => {
    await page.goto('./games/013-maze-race/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // P1 moves up to (7,4)
    await expect(page.locator('[data-row="7"][data-col="4"]')).toHaveAttribute('data-legal-move', 'true');
    await page.locator('[data-row="7"][data-col="4"]').click();
    await expect(page.locator('[data-row="7"][data-col="4"]')).toHaveAttribute('data-pawn', 'P1');

    // P2 switches to Horizontal Wall tool and places wall at h-6-4 (directly above P1 at 7,4!)
    await page.locator('#tool-h').click();
    await page.locator('[data-anchor="h-6-4"]').click();
    await expect(page.locator('[data-wall="h-6-4"]')).toBeVisible();
    await expect(page.locator('#walls-p2')).toContainText('9');

    // Now on P1's turn, (6,4) is blocked by wall h-6-4!
    await expect(page.locator('[data-row="6"][data-col="4"]')).toHaveAttribute('data-legal-move', 'false');

    // Restart resets pawns and walls
    await page.locator('#restart-btn').click();
    await expect(page.locator('#walls-p2')).toContainText('10');
    await expect(page.locator('[data-row="8"][data-col="4"]')).toHaveAttribute('data-pawn', 'P1');
    await expect(page.locator('.mr-wall-bar')).toHaveCount(0);
  });

  test('vs computer replies legally and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/013-maze-race/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');

    await page.locator('[data-row="7"][data-col="4"]').click();
    await expect(page.locator('[data-row="7"][data-col="4"]')).toHaveAttribute('data-pawn', 'P1');

    // Wait for P2 AI to move from (0,4) or place a wall
    await expect(async () => {
      const p2Moved = await page.locator('[data-row="0"][data-col="4"]').getAttribute('data-pawn');
      const wallCount = await page.locator('.mr-wall-bar').count();
      expect(p2Moved === '' || wallCount > 0).toBe(true);
    }).toPass();

    // Restart, move, immediately restart before AI fires
    await page.locator('#restart-btn').click();
    await page.locator('[data-row="7"][data-col="4"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    await expect(page.locator('[data-row="8"][data-col="4"]')).toHaveAttribute('data-pawn', 'P1');
    await expect(page.locator('[data-row="0"][data-col="4"]')).toHaveAttribute('data-pawn', 'P2');
    await expect(page.locator('.mr-wall-bar')).toHaveCount(0);
  });

  test('supports keyboard controls, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/013-maze-race/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('מירוץ מבוך');

    const boardDir = await page.locator('.mr-board-wrap').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    await page.locator('[data-row="8"][data-col="4"]').focus();
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('[data-row="7"][data-col="4"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-row="7"][data-col="4"]')).toHaveAttribute('data-pawn', 'P1');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
