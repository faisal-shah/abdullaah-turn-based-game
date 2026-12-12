import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, query = ''): Promise<void> {
  await page.goto(`./${query}`);
  await page.waitForFunction(() => window.__ready);
  await expect(page.locator('.viewport canvas')).toBeVisible();
}

test('loads the production build at the Pages subpath, branches and saves', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await open(page);
  await expect(page.getByRole('heading', { name: 'Waking in the cell' })).toBeVisible();
  await page.keyboard.press('1');
  await expect(page.getByRole('heading', { name: 'Silence' })).toBeVisible();
  await open(page);
  await expect(page.getByRole('heading', { name: 'Silence' })).toBeVisible();
  await page.getByRole('button', { name: 'Previous choice' }).click();
  await expect(page.getByRole('heading', { name: 'Waking in the cell' })).toBeVisible();
  await page.keyboard.press('3');
  await page.keyboard.press('1');
  await page.waitForFunction(() => window.__ready);
  await page.getByRole('button', { name: 'Say "Ripples!"' }).click();
  await expect(page.getByRole('heading', { name: '"Ripples!"' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('discovers the loop, preserves the journal and keeps scene previews separate', async ({ page }) => {
  await open(page);
  for (const [key, id] of [['1', '02'], ['1', '05'], ['2', '12'], ['1', '25'], ['2', '38']]) {
    await page.keyboard.press(key);
    await expect(page.locator('#scene-index')).toContainText(`Scene ${id}`);
  }
  await expect(page.getByText('Sun Tzu, "Black Moth"')).toBeVisible();
  await page.getByRole('button', { name: 'Wake in the cell again' }).click();
  await page.getByRole('button', { name: 'Journal' }).click();
  await expect(page.getByText('A feeling of home')).toBeVisible();
  await expect(page.getByText('Returns to the cell through the loop: 1')).toBeVisible();
  await expect(page.getByText('The bloodstained journal')).toBeVisible();
  await open(page, '?scene=30');
  await expect(page.getByText('— Sun Tzu', { exact: true })).toBeVisible();
  await open(page);
  await expect(page.getByRole('heading', { name: 'Waking in the cell' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Journal 1' })).toBeVisible();
});

test('falls back to playable story mode when WebGL is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      return type === 'webgl2' ? null : Reflect.apply(original, this, [type, options]);
    } as typeof original;
  });
  await page.goto('./');
  await page.waitForFunction(() => window.__ready);
  await expect(page.locator('.viewport')).toBeHidden();
  await expect(page.getByText('3D unavailable on this device')).toBeVisible();
  await page.getByRole('button', { name: 'Say nothing and stare', exact: false }).click();
  await expect(page.getByRole('heading', { name: 'Silence' })).toBeVisible();
});

test('enters the training duel, enables choices after victory and exposes story mode', async ({ page }) => {
  await open(page, '?scene=7');
  await expect(page.getByRole('button', { name: 'Take the weapons', exact: false })).toBeDisabled();
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyD');
  await expect(page.getByRole('button', { name: 'Practice sparring' })).toBeVisible();
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyD');
  await page.keyboard.press('KeyE');
  const strike = page.getByRole('button', { name: 'Strike', exact: true });
  await expect(strike).toBeVisible();
  await expect(async () => {
    await page.keyboard.press('KeyJ');
    await expect(page.getByText('Duel won.')).toBeVisible({ timeout: 650 });
  }).toPass({ timeout: 10_000, intervals: [100] });
  await expect(page.getByRole('button', { name: 'Take the weapons', exact: false })).toBeEnabled();
  await page.getByRole('button', { name: 'Story mode', exact: true }).click();
  await expect(page.locator('.viewport')).toBeHidden();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('button', { name: '3D adventure', exact: true })).toBeVisible();
});

test('fits landscape phone controls and supports touch choices and movement', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await open(page, '?scene=7');
  const touch = await context.newCDPSession(page);
  const up = await page.getByRole('button', { name: 'Move up' }).boundingBox();
  const right = await page.getByRole('button', { name: 'Move right' }).boundingBox();
  expect(up).not.toBeNull();
  expect(right).not.toBeNull();
  const points = [up!, right!].map(({ x, y, width, height }, id) => ({ x: x + width / 2, y: y + height / 2, id }));
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
  await expect(page.getByRole('button', { name: 'Practice sparring' })).toBeVisible();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.getByRole('button', { name: 'Practice sparring' }).tap();
  await expect(page.getByRole('button', { name: 'Parry', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(844);
  await open(page, '?scene=9');
  await page.getByRole('button', { name: 'Say "Combustion!"' }).tap();
  await expect(page.getByRole('heading', { name: '"Combustion!"' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Move down' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await context.close();
});
