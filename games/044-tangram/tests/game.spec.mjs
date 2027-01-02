import { expect, test } from '@playwright/test';

test.describe('Game 044: Tangram E2E', () => {
  test('opens from catalog, manipulates pieces, uses Hint & Undo, and switches silhouettes', async ({ page }) => {
    const errors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('./index.html');
    await page.locator('a[href*="044-tangram"]').first().click();
    await expect(page).toHaveURL(/044-tangram/);

    await expect(page.locator('#tg-svg')).toBeVisible();
    await expect(page.locator('.tg-piece')).toHaveCount(7);
    await expect(page.locator('#tg-placed')).toContainText('0/7');

    // Select Parallelogram (piece 7) and flip + rotate it
    await page.locator('[data-piece-select="PG"]').click();
    await expect(page.locator('#tg-flip')).toBeEnabled();
    await page.locator('#tg-flip').click();
    await page.locator('#tg-rot-right').click();
    await expect(page.locator('#tg-moves')).toContainText('2');

    // Use Hint to place a piece accurately
    await page.locator('#tg-hint').click();
    await expect(page.locator('#tg-placed')).toContainText('1/7');

    // Undo reverts placed count back to 0/7
    await page.locator('#tg-undo').click();
    await expect(page.locator('#tg-placed')).toContainText('0/7');

    // Switch difficulty and silhouette
    await page.locator('#tg-difficulty').selectOption('hard');
    await expect(page.locator('#tg-level option')).toHaveCount(4);
    await page.locator('#tg-next').click();
    await expect(page.locator('#tg-level')).toHaveValue('1');

    // Reset works cleanly
    await page.locator('#tg-reset').click();
    await expect(page.locator('#tg-moves')).toContainText('0');

    expect(errors).toEqual([]);
  });

  test('supports keyboard controls, Hebrew RTL with .ltr-board, and mobile 375x667 without overflow', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/044-tangram/index.html');
    await expect(page.locator('#tg-svg')).toBeVisible();

    // Keyboard select piece 3, rotate with R, nudge with ArrowUp
    await page.keyboard.press('3');
    await expect(page.locator('[data-piece-select="MT"]')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('r');
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('#tg-moves')).toContainText('2');

    // Switch to Hebrew RTL
    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('טנגרם');
    const boardDir = await page.locator('.tg-board-wrap').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Verify no horizontal overflow at 375px width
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

    await page.goto('./games/044-tangram/index.html');
    await expect(page.locator('#tg-svg')).toBeVisible();
    await page.locator('#tg-hint').click();
    await expect(page.locator('#tg-placed')).toContainText('1/7');
  });
});
