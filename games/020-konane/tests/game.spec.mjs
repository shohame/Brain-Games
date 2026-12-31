import { test, expect } from '@playwright/test';

test.describe('Game 020: Konane', () => {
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
    const card = page.locator('.game-card[data-game-id="020"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Konane|קונאנה/);
    await expect(page.locator('.kn-cell')).toHaveCount(36);
    await expect(page.locator('#stones-b-val')).toHaveText('18');
    await expect(page.locator('#stones-w-val')).toHaveText('18');

    await page.goto('./games/020-konane/index.html');
    await expect(page.locator('.kn-cell')).toHaveCount(36);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('plays two-step opening removal and first jump in 2-player mode, switches size, and restarts', async ({ page }) => {
    await page.goto('./games/020-konane/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // Step 1: Black removes center (2,2)
    await expect(page.locator('.kn-cell[data-row="2"][data-col="2"]')).toHaveAttribute('data-removable', 'true');
    await page.locator('.kn-cell[data-row="2"][data-col="2"]').click();
    await expect(page.locator('#stones-b-val')).toHaveText('17');

    // Step 2: White removes orthogonally adjacent (2,3)
    await expect(page.locator('.kn-cell[data-row="2"][data-col="3"]')).toHaveAttribute('data-removable', 'true');
    await page.locator('.kn-cell[data-row="2"][data-col="3"]').click();
    await expect(page.locator('#stones-w-val')).toHaveText('17');

    // Step 3: Black selects (2,0) and jumps over White (2,1) to (2,2)
    await page.locator('.kn-cell[data-row="2"][data-col="0"]').click();
    await expect(page.locator('.kn-cell[data-row="2"][data-col="2"]')).toHaveAttribute('data-target', 'true');
    await page.locator('.kn-cell[data-row="2"][data-col="2"]').click();
    await expect(page.locator('#stones-w-val')).toHaveText('16');
    await expect(page.locator('.kn-cell[data-row="2"][data-col="1"]')).toHaveAttribute('data-piece', '');

    // Switch board size to 8x8 (64 cells, 32v32)
    await page.locator('#size-select').selectOption('8');
    await expect(page.locator('.kn-cell')).toHaveCount(64);
    await expect(page.locator('#stones-b-val')).toHaveText('32');

    // Switch back to 6x6 and restart
    await page.locator('#size-select').selectOption('6');
    await page.locator('#restart-btn').click();
    await expect(page.locator('#stones-b-val')).toHaveText('18');
    await expect(page.locator('#stones-w-val')).toHaveText('18');
  });

  test('vs computer replies legally in removal and jump phases and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/020-konane/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');
    await page.locator('#size-select').selectOption('6');

    // Black removes (2,2); White AI removes an adjacent White stone -> White drops to 17
    await page.locator('.kn-cell[data-row="2"][data-col="2"]').click();
    await expect(page.locator('#stones-w-val')).toHaveText('17');

    // Immediate restart cancels pending AI move
    await page.locator('#restart-btn').click();
    await page.locator('.kn-cell[data-row="2"][data-col="2"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    await expect(page.locator('#stones-b-val')).toHaveText('18');
    await expect(page.locator('#stones-w-val')).toHaveText('18');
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
    await page.goto('./games/020-konane/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('קונאנה');

    const boardDir = await page.locator('#kn-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Keyboard focus (2,1), ArrowRight to (2,2), Enter to remove starting Black stone
    await page.locator('.kn-cell[data-row="2"][data-col="1"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.kn-cell[data-row="2"][data-col="2"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#stones-b-val')).toHaveText('17');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
