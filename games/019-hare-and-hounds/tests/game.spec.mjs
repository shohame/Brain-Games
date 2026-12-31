import { test, expect } from '@playwright/test';

test.describe('Game 019: Hare and Hounds', () => {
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
    const card = page.locator('.game-card[data-game-id="019"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Hare and Hounds|ארנב וכלבי ציד/);
    await expect(page.locator('.hh-node')).toHaveCount(11);
    await expect(page.locator('.hh-node[data-node="10"]')).toHaveAttribute('data-piece', 'H');
    await expect(page.locator('.hh-node[data-node="0"]')).toHaveAttribute('data-piece', 'D');

    await page.goto('./games/019-hare-and-hounds/index.html');
    await expect(page.locator('.hh-node')).toHaveCount(11);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('plays vertical and advancing hound moves, tracks stall counter, moves hare, and restarts', async ({ page }) => {
    await page.goto('./games/019-hare-and-hounds/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();
    await expect(page.locator('#side-group')).toBeHidden();

    // Hound 1 moves vertically to 2 -> stall counter becomes 1 / 10
    await page.locator('.hh-node[data-node="1"]').click();
    await expect(page.locator('.hh-node[data-node="2"]')).toHaveAttribute('data-target', 'true');
    await page.locator('.hh-node[data-node="2"]').click();
    await expect(page.locator('#stall-val')).toHaveText('1 / 10');

    // Hare is auto-selected at 10 -> click 8 to move Hare left
    await expect(page.locator('.hh-node[data-node="8"]')).toHaveAttribute('data-target', 'true');
    await page.locator('.hh-node[data-node="8"]').click();
    await expect(page.locator('.hh-node[data-node="8"]')).toHaveAttribute('data-piece', 'H');

    // Hound 2 advances rightward to 5 -> stall counter resets to 0 / 10
    await page.locator('.hh-node[data-node="2"]').click();
    await page.locator('.hh-node[data-node="5"]').click();
    await expect(page.locator('#stall-val')).toHaveText('0 / 10');

    // Restart restores initial nodes
    await page.locator('#restart-btn').click();
    await expect(page.locator('.hh-node[data-node="10"]')).toHaveAttribute('data-piece', 'H');
    await expect(page.locator('.hh-node[data-node="1"]')).toHaveAttribute('data-piece', 'D');
  });

  test('vs computer works as Hounds or Hare and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/019-hare-and-hounds/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#side-select').selectOption('D');
    await page.locator('#difficulty-select').selectOption('medium');

    // Move Hound 0 -> 2; Hare AI moves away from node 10
    await page.locator('.hh-node[data-node="0"]').click();
    await page.locator('.hh-node[data-node="2"]').click();

    await expect(async () => {
      const tip = await page.locator('.hh-node[data-node="10"]').getAttribute('data-piece');
      expect(tip).toBe('');
    }).toPass();

    // Immediate restart cancels pending AI move
    await page.locator('#restart-btn').click();
    await page.locator('.hh-node[data-node="0"]').click();
    await page.locator('.hh-node[data-node="2"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    await expect(page.locator('.hh-node[data-node="0"]')).toHaveAttribute('data-piece', 'D');
    await expect(page.locator('.hh-node[data-node="10"]')).toHaveAttribute('data-piece', 'H');

    // Switch side to Hare -> Hounds AI opens automatically
    await page.locator('#side-select').selectOption('H');
    await expect(async () => {
      const moved = await page.locator('.hh-node[data-node="2"], .hh-node[data-node="4"], .hh-node[data-node="5"], .hh-node[data-node="6"]').evaluateAll(
        (els) => els.some((el) => el.dataset.piece === 'D'),
      );
      expect(moved).toBe(true);
    }).toPass();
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
    await page.goto('./games/019-hare-and-hounds/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('ארנב וכלבי ציד');

    const boardDir = await page.locator('#hh-board-wrap').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Keyboard select Hound 0, ArrowRight to node 2, Enter to move
    await page.locator('.hh-node[data-node="0"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.hh-node[data-node="2"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.hh-node[data-node="2"]')).toHaveAttribute('data-piece', 'D');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
