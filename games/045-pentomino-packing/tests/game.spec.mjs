import { expect, test } from '@playwright/test';

test.describe('Game 045: Pentomino Packing E2E', () => {
  test('opens from catalog, rotates/flips/places/removes pieces, uses Hint & Undo, and switches boards', async ({ page }) => {
    const errors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('./index.html');
    await page.locator('a[href*="045-pentomino-packing"]').first().click();
    await expect(page).toHaveURL(/045-pentomino-packing/);

    await expect(page.locator('#pp-board')).toBeVisible();
    await expect(page.locator('.pp-piece-card')).toHaveCount(4);
    await expect(page.locator('#pp-covered')).toContainText('0/20');

    // Select I piece and place at top-left (0, 0)
    await page.locator('[data-piece="I"]').click();
    await page.locator('.pp-cell[data-r="0"][data-c="0"]').click();
    await expect(page.locator('#pp-covered')).toContainText('5/20');

    // Click placed I cell to pick it back up
    await page.locator('.pp-cell[data-r="0"][data-c="0"]').click();
    await expect(page.locator('#pp-covered')).toContainText('0/20');

    // Use Hint to place a valid piece
    await page.locator('#pp-hint').click();
    await expect(page.locator('#pp-covered')).toContainText('5/20');

    // Undo reverts it
    await page.locator('#pp-undo').click();
    await expect(page.locator('#pp-covered')).toContainText('0/20');

    // Switch difficulty to hard (12 pentominoes)
    await page.locator('#pp-difficulty').selectOption('hard');
    await expect(page.locator('.pp-piece-card')).toHaveCount(12);
    await page.locator('#pp-next').click();
    await expect(page.locator('#pp-level')).toHaveValue('1');

    // Reset works cleanly
    await page.locator('#pp-reset').click();
    await expect(page.locator('#pp-moves')).toContainText('0');

    expect(errors).toEqual([]);
  });

  test('supports keyboard controls, Hebrew RTL with .ltr-board, and mobile 375x667 without overflow', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/045-pentomino-packing/index.html');
    await expect(page.locator('#pp-board')).toBeVisible();

    // Rotate and flip with keyboard, navigate cursor with Arrow keys
    await page.keyboard.press('r');
    await page.keyboard.press('f');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.pp-cell.is-cursor')).toHaveAttribute('data-c', '1');

    // Switch to Hebrew RTL
    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('פנטומינו');
    const boardDir = await page.locator('.pp-board-wrap').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);
  });

  test('remains playable when localStorage is blocked', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.goto('./games/045-pentomino-packing/index.html');
    await expect(page.locator('#pp-board')).toBeVisible();
    await page.locator('#pp-hint').click();
    await expect(page.locator('#pp-covered')).toContainText('5/20');
  });
});
