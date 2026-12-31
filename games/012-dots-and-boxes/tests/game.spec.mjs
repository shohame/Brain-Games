import { test, expect } from '@playwright/test';

test.describe('Game 012: Dots and Boxes', () => {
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
    const card = page.locator('.game-card[data-game-id="012"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Dots and Boxes|קווים וריבועים/);
    await expect(page.locator('.dab-box')).toHaveCount(16); // 4x4 default

    await page.goto('./games/012-dots-and-boxes/index.html');
    await expect(page.locator('.dab-box')).toHaveCount(16);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('closes a box in 2-player mode, awards point and extra turn, switches size, and restarts', async ({ page }) => {
    await page.goto('./games/012-dots-and-boxes/index.html');
    await page.locator('#size-select').selectOption('3');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();
    await expect(page.locator('.dab-box')).toHaveCount(9);

    // A: h-0-0, B: h-1-0, A: v-0-0, B: v-0-1 (closes box 0-0 for B and earns extra turn!)
    await page.locator('[data-edge="h-0-0"]').click();
    await expect(page.locator('[data-edge="h-0-0"]')).toBeDisabled();
    await page.locator('[data-edge="h-1-0"]').click();
    await page.locator('[data-edge="v-0-0"]').click();
    await page.locator('[data-edge="v-0-1"]').click();

    await expect(page.locator('[data-box="0-0"]')).toHaveAttribute('data-owner', 'B');
    await expect(page.locator('#boxes-b')).toContainText('1');

    // Extra turn belongs to B: drawing h-0-1 should be owned by B
    await page.locator('[data-edge="h-0-1"]').click();
    await expect(page.locator('[data-edge="h-0-1"]')).toHaveAttribute('data-owner', 'B');

    // Restart clears all edges and boxes
    await page.locator('#restart-btn').click();
    await expect(page.locator('#boxes-b')).toContainText('0');
    await expect(page.locator('[data-box="0-0"]')).toHaveAttribute('data-owner', '');
  });

  test('vs computer makes legal AI move and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/012-dots-and-boxes/index.html');
    await page.locator('#size-select').selectOption('3');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');

    await page.locator('[data-edge="h-0-0"]').click();
    await expect(page.locator('[data-edge="h-0-0"]')).toHaveAttribute('data-owner', 'A');
    await expect(page.locator('.dab-edge[data-owner="B"]')).toHaveCount(1);

    // Restart, draw edge, immediately restart before AI timer fires
    await page.locator('#restart-btn').click();
    await page.locator('[data-edge="h-0-0"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(420);
    await expect(page.locator('.dab-edge[data-owner="A"]')).toHaveCount(0);
    await expect(page.locator('.dab-edge[data-owner="B"]')).toHaveCount(0);
  });

  test('supports keyboard play, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/012-dots-and-boxes/index.html');
    await page.locator('#size-select').selectOption('3');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('קווים וריבועים');

    const boardDir = await page.locator('#dab-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    await page.locator('[data-edge="h-0-0"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-edge="h-0-0"]')).toHaveAttribute('data-owner', 'A');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
