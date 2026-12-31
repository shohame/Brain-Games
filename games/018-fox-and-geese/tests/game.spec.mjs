import { test, expect } from '@playwright/test';

test.describe('Game 018: Fox and Geese', () => {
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
    const card = page.locator('.game-card[data-game-id="018"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Fox and Geese|שועל ואווזים/);
    await expect(page.locator('.fg-node')).toHaveCount(33);
    await expect(page.locator('#geese-left-val')).toHaveText('13');
    await expect(page.locator('.fg-node[data-row="3"][data-col="3"]')).toHaveAttribute('data-piece', 'F');

    await page.goto('./games/018-fox-and-geese/index.html');
    await expect(page.locator('.fg-node')).toHaveCount(33);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('plays goose advance and fox jump capture in 2-player mode and restarts cleanly', async ({ page }) => {
    await page.goto('./games/018-fox-and-geese/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();
    await expect(page.locator('#side-group')).toBeHidden();

    // Goose (4,2) steps up to (3,2)
    await page.locator('.fg-node[data-row="4"][data-col="2"]').click();
    await expect(page.locator('.fg-node[data-row="3"][data-col="2"]')).toHaveAttribute('data-target', 'true');
    await page.locator('.fg-node[data-row="3"][data-col="2"]').click();
    await expect(page.locator('.fg-node[data-row="3"][data-col="2"]')).toHaveAttribute('data-piece', 'G');

    // Fox is auto-selected at (3,3) and can jump left over (3,2) to (3,1)
    await expect(page.locator('.fg-node[data-row="3"][data-col="1"]')).toHaveAttribute('data-target', 'true');
    await page.locator('.fg-node[data-row="3"][data-col="1"]').click();

    await expect(page.locator('#geese-left-val')).toHaveText('12');
    await expect(page.locator('.fg-node[data-row="3"][data-col="1"]')).toHaveAttribute('data-piece', 'F');
    await expect(page.locator('.fg-node[data-row="3"][data-col="2"]')).toHaveAttribute('data-piece', '');

    // Restart restores 13 geese and Fox at center
    await page.locator('#restart-btn').click();
    await expect(page.locator('#geese-left-val')).toHaveText('13');
    await expect(page.locator('.fg-node[data-row="3"][data-col="3"]')).toHaveAttribute('data-piece', 'F');
  });

  test('vs computer works as Geese or Fox and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/018-fox-and-geese/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#side-select').selectOption('G');
    await page.locator('#difficulty-select').selectOption('medium');

    // Human Geese moves (4,2) -> (3,2); Fox AI moves from (3,3) (likely jumping (3,2)!)
    await page.locator('.fg-node[data-row="4"][data-col="2"]').click();
    await page.locator('.fg-node[data-row="3"][data-col="2"]').click();

    await expect(async () => {
      const center = await page.locator('.fg-node[data-row="3"][data-col="3"]').getAttribute('data-piece');
      expect(center).toBe('');
    }).toPass();

    // Immediate restart cancels pending AI move
    await page.locator('#restart-btn').click();
    await page.locator('.fg-node[data-row="4"][data-col="2"]').click();
    await page.locator('.fg-node[data-row="3"][data-col="2"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    await expect(page.locator('#geese-left-val')).toHaveText('13');
    await expect(page.locator('.fg-node[data-row="3"][data-col="3"]')).toHaveAttribute('data-piece', 'F');

    // Switch side to play as Fox -> Geese AI opens automatically
    await page.locator('#side-select').selectOption('F');
    await expect(async () => {
      const row3Geese = await page.locator('.fg-node[data-row="3"][data-piece="G"]').count();
      expect(row3Geese).toBeGreaterThan(0);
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
    await page.goto('./games/018-fox-and-geese/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('שועל ואווזים');

    const boardDir = await page.locator('#fg-board-wrap').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Keyboard select Goose (4,2), ArrowUp to (3,2), Enter to move
    await page.locator('.fg-node[data-row="4"][data-col="2"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('.fg-node[data-row="3"][data-col="2"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.fg-node[data-row="3"][data-col="2"]')).toHaveAttribute('data-piece', 'G');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
