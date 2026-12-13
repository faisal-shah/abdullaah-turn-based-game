import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, query = ''): Promise<void> {
  await page.goto(`./${query}`);
  await page.waitForFunction(() => window.__ready);
  await expect(page.locator('.viewport canvas')).toBeVisible();
}

async function finishCellEscape(page: Page, walkOut = false): Promise<void> {
  const worldActions = page.locator('#actions');
  await expect(page.getByText('Picking up the keys…', { exact: true })).toBeVisible();
  await expect(page.locator('#game')).not.toHaveClass(/\bperforming\b/);
  await expect(page.locator('#scene-index')).toHaveText('Scene 02');
  if (walkOut) await page.keyboard.press('2');
  const walk = worldActions.getByRole('button', { name: 'Walk to the gate', exact: true });
  if (await walk.isVisible()) await walk.click();
  await worldActions.getByRole('button', { name: 'Unlock the gate', exact: true }).click();
  await expect(page.getByText('Unlocking the door…', { exact: true })).toBeVisible();
  const leave = worldActions.getByRole('button', { name: 'Leave the cell', exact: true });
  await expect(leave).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('Scene 02');
  if (walkOut) {
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyD');
    try { await expect(page.getByRole('heading', { name: 'The keys', exact: true })).toBeVisible(); }
    finally {
      await page.keyboard.up('KeyW');
      await page.keyboard.up('KeyD');
    }
  } else {
    await leave.click();
    await expect(page.getByRole('heading', { name: 'The keys', exact: true })).toBeVisible();
  }
}

test('loads the production build at the Pages subpath, branches and saves', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await open(page);
  await expect(page.getByRole('heading', { name: 'Waking in the cell' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Say nothing', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Read story' }).click();
  await expect(page.getByRole('button', { name: /Say nothing and stare/ })).toBeVisible();
  await page.getByRole('button', { name: 'Hide story' }).click();
  await page.keyboard.press('1');
  await expect(page.getByRole('heading', { name: 'Silence' })).toBeVisible();
  await open(page);
  await expect(page.getByRole('heading', { name: 'Silence' })).toBeVisible();
  await page.getByRole('button', { name: 'Previous choice' }).click();
  await expect(page.getByRole('heading', { name: 'Waking in the cell' })).toBeVisible();
  await page.keyboard.press('3');
  await expect(page.locator('#scene-index')).toBeVisible();
  await expect(page.locator('#scene-index')).toContainText('Scene 04');
  await expect(page.getByRole('heading', { name: /Who are YOU/ })).toBeVisible();
  await page.keyboard.press('1');
  await page.waitForFunction(() => window.__ready);
  await page.getByRole('button', { name: 'Say "Ripples!"' }).click();
  await expect(page.getByText('Casting…', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '"Ripples!"' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('discovers the loop, preserves the journal and keeps scene previews separate', async ({ page }) => {
  await open(page);
  await page.keyboard.press('1');
  await expect(page.getByRole('heading', { name: 'Silence', exact: true })).toBeVisible();
  await page.keyboard.press('1');
  await finishCellEscape(page);
  await page.keyboard.press('2');
  const right = page.getByRole('button', { name: 'Take right corridor' });
  await expect(right).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('Scene 05');
  await page.keyboard.press('2');
  await expect(page.locator('#scene-index')).toHaveText('Scene 12');
  await page.waitForFunction(() => window.__ready);
  for (const [key, id] of [['1', '25'], ['2', '38']]) {
    await page.keyboard.press(key);
    await expect(page.locator('#scene-index')).toContainText(`Scene ${id}`);
    await expect(page.locator('#scene-index')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Read story' }).click();
  await expect(page.getByText('Sun Tzu, "Black Moth"')).toBeVisible();
  await page.getByRole('button', { name: 'Wake in the cell again' }).click();
  await expect(page.getByRole('heading', { name: 'Waking in the cell' })).toBeVisible();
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

test('fills the window and lets the player unlock and walk out of the cell', async ({ page }) => {
  await open(page, '?scene=2');
  const viewport = await page.locator('#viewport').boundingBox();
  expect(viewport).toEqual({ x: 0, y: 0, ...page.viewportSize() });
  await expect(page.locator('#chapter-body')).toBeHidden();
  await page.getByRole('button', { name: 'Read story' }).click();
  await expect(page.getByText(/the crazed man has dropped his ring of keys/)).toBeVisible();
  await page.getByRole('button', { name: 'Hide story' }).click();
  await page.getByRole('button', { name: /Grab the keys quietly/ }).click();
  await finishCellEscape(page, true);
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

for (const [side, arrival, tool, destination] of [
  ['left archway', 'The left archway', 'Pull the lever', 'Slamming the door'],
  ['right corridor', 'The right path', 'Read the journal', 'The journal'],
]) {
  test(`walks the ${side} and activates “${tool}” in 3D`, async ({ page }) => {
    await open(page, '?scene=5');
    const actions = page.locator('#actions');
    if (side === 'left archway') {
      await expect(page.locator('#choices')).toBeHidden();
      await page.keyboard.press('1');
      await expect(page.locator('#scene-index')).toHaveText('Scene 05');
      await expect(actions.getByRole('button', { name: 'Walk to left archway' })).toBeHidden();
      await actions.getByRole('button', { name: 'Walk to the runestone' }).click();
      await actions.getByRole('button', { name: 'Cast Ripples', exact: true }).click();
      await expect(page.getByText('Lifting the runestone…', { exact: true })).toBeVisible();
      await actions.getByRole('button', { name: 'Walk to the plate' }).click();
      await expect(actions.getByRole('button', { name: 'Set the weight down' })).toBeVisible();
      await page.keyboard.press('KeyE');
      await expect(page.getByText('Opening the left gate…', { exact: true })).toBeVisible();
    }
    await page.getByRole('button', { name: `Walk to ${side}` }).click();
    await page.getByRole('button', { name: `Take ${side}` }).click();
    await expect(page.getByRole('heading', { name: arrival, exact: true })).toBeVisible();
    await page.waitForFunction(() => window.__ready);
    const approach = page.getByRole('button', { name: 'Walk to the marker' });
    if (await approach.isVisible()) await approach.click();
    await page.getByRole('button', { name: tool, exact: true }).click();
    if (tool === 'Pull the lever') await expect(page.getByText('Pulling the lever…', { exact: true })).toBeVisible();
    if (tool === 'Read the journal') await expect(page.getByText('Opening the journal…', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: destination, exact: true })).toBeVisible();
  });
}

test('remembers Combustion and melts the seal before taking the library passage', async ({ page }) => {
  await page.addInitScript(() => {
    const key = 'abdullaah-turn-based-game.save';
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({ version: 1, path: [1, 2, 5], memories: [9], loops: 0, endings: [] }));
    }
  });
  await open(page);
  const actions = page.locator('#actions');
  const fire = actions.getByRole('button', { name: 'Combustion on the seal', exact: true });
  const take = actions.getByRole('button', { name: 'Take left archway', exact: true });
  await expect(take).toBeHidden();
  await fire.click();
  await expect(page.getByText('Melting the frost seal…', { exact: true })).toBeVisible();
  await expect(take).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('Scene 05');
  await take.click();
  await expect(page.getByRole('heading', { name: 'The left archway', exact: true })).toBeVisible();

  await open(page, '?scene=5');
  await expect(fire).toBeHidden();
  await expect(actions.getByRole('button', { name: 'Walk to the runestone', exact: true })).toBeVisible();
});

test('pushes open the castle door and walks through before the next scene', async ({ page }) => {
  await open(page, '?scene=10');
  await page.getByRole('button', { name: 'Choose the left door', exact: true }).click();
  await expect(page.getByText('Pushing open the door…', { exact: true })).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('Scene 10');
  await expect(page.getByRole('heading', { name: 'The left door', exact: true })).toBeVisible();
});

test('walks through the temple gate behind Imral before meeting the challenger', async ({ page }) => {
  await open(page, '?scene=16');
  await page.getByRole('button', { name: 'Go in with Imral', exact: true }).click();
  await expect(page.getByText('Following Imral…', { exact: true })).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('Scene 16');
  await expect(page.getByRole('heading', { name: 'Going in', exact: true })).toBeVisible();
  await page.waitForFunction(() => window.__ready);
  await expect(page.locator('#objective')).toHaveText('Face the temple challenger');
});

test('takes the map from the corpse room with the interact key', async ({ page }) => {
  await open(page, '?scene=21');
  await page.keyboard.press('KeyE');
  await expect(page.locator('#actions').getByRole('button', { name: 'Take the map', exact: true })).toBeVisible();
  await page.keyboard.press('KeyE');
  await expect(page.getByText('Taking the map…', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Taking the map' })).toBeVisible();
});

test('reads the map and follows either trail beyond the castle', async ({ page }) => {
  const actions = page.locator('#actions');
  await open(page, '?scene=35');
  await actions.getByRole('button', { name: 'Walk to the map', exact: true }).click();
  await expect(actions.getByRole('button', { name: 'Check the map', exact: true })).toBeVisible();
  await page.keyboard.press('KeyE');
  await expect(page.locator('#objective')).toContainText('The map bears the name');
  await actions.getByRole('button', { name: 'Walk to traveler’s trail', exact: true }).click();
  await actions.getByRole('button', { name: 'Take traveler’s trail', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The traveler', exact: true })).toBeVisible();

  await open(page, '?scene=35');
  await actions.getByRole('button', { name: 'Walk to village road', exact: true }).click();
  await actions.getByRole('button', { name: 'Take village road', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The village', exact: true })).toBeVisible();
});

test('follows the direction arrow to an off-screen map on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 304, height: 700 });
  await open(page, '?scene=35');
  const arrow = page.locator('#world-marker.edge-marker');
  if (!await arrow.isVisible()) {
    await page.keyboard.down('KeyA');
    try { await expect(arrow).toBeVisible(); }
    finally { await page.keyboard.up('KeyA'); }
  }
  await arrow.click();
  await expect(page.locator('#actions').getByRole('button', { name: 'Check the map', exact: true })).toBeVisible();
});

test('talks to No-name and follows the lantern trail to the keep', async ({ page }) => {
  await open(page, '?scene=48');
  const chapter = page.locator('#chapter');
  await expect(chapter).toHaveClass(/\bscene-hud\b/);
  const chapterBounds = (await chapter.boundingBox())!;
  const promptBounds = (await page.locator('#interaction').boundingBox())!;
  expect(chapterBounds.x + chapterBounds.width).toBeLessThan(promptBounds.x);
  const actions = page.locator('#actions');
  await actions.getByRole('button', { name: 'Walk to No-name', exact: true }).click();
  await actions.getByRole('button', { name: 'Speak to No-name', exact: true }).click();
  await expect(page.locator('#objective')).toContainText('No-name points out the lantern trail');
  await actions.getByRole('button', { name: 'Walk to lantern trail', exact: true }).click();
  const takeTrail = actions.getByRole('button', { name: 'Take lantern trail', exact: true });
  await expect(takeTrail).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('Scene 48');
  await takeTrail.click();
  await expect(page.getByRole('heading', { name: 'The Warden’s chamber', exact: true })).toBeVisible();
});

test('walks into the public arena and waits for the vote before recording the ending', async ({ page }) => {
  await page.addInitScript(() => {
    const key = 'abdullaah-turn-based-game.save';
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({ version: 1, path: [1, 4, 10], memories: [], loops: 0, endings: [] }));
    }
  });
  await open(page);
  await page.getByRole('button', { name: 'Surrender', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The arena trial', exact: true })).toBeVisible();
  await page.waitForFunction(() => window.__ready);
  await expect(page.locator('#journal-count')).toHaveText('0');
  const actions = page.locator('#actions');
  await actions.getByRole('button', { name: 'Walk into the ring', exact: true }).click();
  await actions.getByRole('button', { name: 'Face the verdict', exact: true }).click();
  await expect(page.getByText('The crowd is voting…', { exact: true })).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('Scene 22');
  await expect(page.getByText('The crowd votes. The young prince claims your service.', { exact: true })).toBeVisible();
  await expect(page.locator('#journal-count')).toHaveText('1');
  await page.reload();
  await page.waitForFunction(() => window.__ready);
  await expect(page.locator('#scene-index')).toHaveText('The End · Scene 22');
  await expect(actions.getByRole('button', { name: 'Face the verdict', exact: true })).toBeHidden();
});

test('greets the villager to finish the homecoming', async ({ page }) => {
  await open(page, '?scene=37');
  await expect(page.locator('#scene-index')).toHaveText('Scene 37');
  const actions = page.locator('#actions');
  await actions.getByRole('button', { name: 'Walk to the marker', exact: true }).click();
  await expect(actions.getByRole('button', { name: 'Greet the villager', exact: true })).toBeVisible();
  await page.keyboard.press('KeyE');
  await expect(page.getByText('Bulla! You’re home.', { exact: true })).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('The End · Scene 37');
});

test('hears the Guild and waits for its envoy to disappear before the ending', async ({ page }) => {
  await open(page, '?scene=31');
  const actions = page.locator('#actions');
  await actions.getByRole('button', { name: 'Walk to the marker', exact: true }).click();
  await actions.getByRole('button', { name: 'Hear the Guild', exact: true }).click();
  await expect(page.getByText('The envoy scatters into the wind…', { exact: true })).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('Scene 31');
  await expect(page.getByText('The Guild gives you another chance.', { exact: true })).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('The End · Scene 31');
});

test('places the summoning cookie and waits for the twins before the ending', async ({ page }) => {
  await open(page, '?scene=43');
  const actions = page.locator('#actions');
  await expect(page.locator('#scene-index')).toHaveText('Scene 43');
  await actions.getByRole('button', { name: 'Walk to the marker', exact: true }).click();
  await actions.getByRole('button', { name: 'Place the cookie', exact: true }).click();
  await expect(page.getByText('Placing the cookie…', { exact: true })).toBeVisible();
  await expect(page.getByText('The twins are arriving…', { exact: true })).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('Scene 43');
  await expect(page.getByText('The twins arrive. Both have eyes for the cookie.', { exact: true })).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('The End · Scene 43');
});

test('casts Rubble with a rumble and waits for the pillars before the ending', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      if ((args[2] ?? 0) > 1) document.documentElement.dataset.rumblePlayed = 'true';
    };
  });
  await open(page, '?scene=47');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Off', exact: true }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  const actions = page.locator('#actions');
  await actions.getByRole('button', { name: 'Walk to the marker', exact: true }).click();
  await actions.getByRole('button', { name: 'Cast Rubble!', exact: true }).click();
  await expect(page.getByText('Casting Rubble…', { exact: true })).toBeVisible();
  await expect(page.getByText('The pillars are falling…', { exact: true })).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('Scene 47');
  await expect(page.locator('html')).toHaveAttribute('data-rumble-played', 'true');
  await expect(page.getByText('The dust settles. The throne room falls silent.', { exact: true })).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('The End · Scene 47');
  expect(errors).toEqual([]);
});

test('clicks to walk and plays footsteps with sound effects enabled', async ({ page }) => {
  await page.addInitScript(() => {
    const createOscillator = AudioContext.prototype.createOscillator;
    let toneCount = 0;
    AudioContext.prototype.createOscillator = function (this: AudioContext) {
      document.documentElement.dataset.toneCount = String(++toneCount);
      return createOscillator.call(this);
    };
  });
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Off', exact: true }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  const heard = Number(await page.locator('html').getAttribute('data-tone-count'));
  await page.getByRole('button', { name: 'Approach the marker to speak to imral' }).click();
  await expect(page.getByRole('button', { name: 'Speak to Imral', exact: true })).toBeVisible();
  await expect.poll(async () => Number(await page.locator('html').getAttribute('data-tone-count'))).toBeGreaterThan(heard);
});

test('enters the training duel, enables choices after victory and exposes story mode', async ({ page }) => {
  await open(page, '?scene=7');
  const nextChoice = page.getByRole('button', { name: 'Take the weapons and follow Imral', exact: true });
  await expect(nextChoice).toBeHidden();
  await page.getByRole('button', { name: 'Read story', exact: true }).click();
  await expect(page.locator('#choices').getByRole('button').first()).toBeDisabled();
  await page.getByRole('button', { name: 'Hide story', exact: true }).click();
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyD');
  await expect(page.getByRole('button', { name: 'Practice sparring', exact: true })).toBeVisible();
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyD');
  await page.keyboard.press('KeyE');
  const strike = page.getByRole('button', { name: 'Strike', exact: true });
  await expect(strike).toBeVisible();
  await expect(nextChoice).toBeHidden();
  await expect(async () => {
    await page.keyboard.press('KeyJ');
    await expect(page.getByText('Duel won.')).toBeVisible({ timeout: 650 });
  }).toPass({ timeout: 10_000, intervals: [100] });
  await expect(nextChoice).toBeVisible();
  await expect(nextChoice).toBeEnabled();
  await page.getByRole('button', { name: 'Story mode', exact: true }).click();
  await expect(page.locator('.viewport')).toBeHidden();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('button', { name: '3D adventure', exact: true })).toBeVisible();
});

test('dodges the Warlord’s heavy swing and hits back', async ({ page }) => {
  await open(page, '?scene=46');
  await expect(page.locator('#scene-index')).toHaveText('Scene 46');
  await expect(page.getByRole('button', { name: 'Start a new journey' })).toBeHidden();
  const actions = page.locator('#actions');
  const approach = actions.getByRole('button', { name: 'Walk to the marker', exact: true });
  if (await approach.isVisible()) await approach.click();
  await actions.getByRole('button', { name: 'Duel the Warlord', exact: true }).click();
  await expect(page.locator('#interaction')).toHaveClass(/\bcleave-time\b/);
  await page.waitForFunction(() => {
    if (document.getElementById('objective')?.textContent !== 'Dodge now!') return false;
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL', key: 'l' }));
    return true;
  });
  await expect(page.getByText('The swing missed. Counter now.', { exact: true })).toBeVisible();
  await page.keyboard.press('KeyJ');
  await expect(page.getByText('Opponent: 2', { exact: true })).toBeVisible();
  await expect(page.getByLabel('3 of 3 hearts', { exact: true })).toBeVisible();
  await expect(async () => {
    await page.keyboard.press('KeyJ');
    await expect(page.getByText('Duel won.')).toBeVisible({ timeout: 550 });
  }).toPass({ timeout: 10_000, intervals: [100] });
  await expect(page.locator('#scene-index')).toHaveText('The End · Scene 46');
  await expect(page.getByRole('button', { name: 'Start a new journey' })).toBeVisible();
});

test('breaks the Warden’s ward and saves the ending after he falls', async ({ page }) => {
  await page.addInitScript(() => {
    const key = 'abdullaah-turn-based-game.save';
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({ version: 1, path: [1, 3, 7, 16, 29, 42], memories: [29], loops: 0, endings: [] }));
    }
  });
  await open(page);
  await expect(page.getByRole('heading', { name: 'The Warden’s chamber', exact: true })).toBeVisible();
  await expect(page.locator('#journal-count')).toHaveText('0');
  const actions = page.locator('#actions');
  const walk = actions.getByRole('button', { name: 'Walk to the marker', exact: true });
  if (await walk.isVisible()) await walk.click();
  await actions.getByRole('button', { name: 'Face the Warden', exact: true }).click();

  const keyOnCue = (text: string, code: string) => page.waitForFunction(([text, code]) => {
    if (document.getElementById('objective')?.textContent !== text) return false;
    document.dispatchEvent(new KeyboardEvent('keydown', { code, key: code.slice(-1).toLowerCase() }));
    return true;
  }, [text, code], { timeout: 15_000 });
  await keyOnCue('Parry now!', 'KeyK');
  await keyOnCue('Parried. Strike now for a heavy hit.', 'KeyJ');
  await expect(page.getByText('Opponent: 3', { exact: true })).toBeVisible();
  await keyOnCue('Dodge now!', 'KeyL');
  await keyOnCue('The swing missed. Counter now.', 'KeyJ');
  await expect(page.getByText('The Warden falls…', { exact: true })).toBeVisible();
  await expect(page.locator('#scene-index')).toHaveText('Scene 42');
  await expect(page.locator('#scene-index')).toHaveText('The End · Scene 42');
  await expect(page.locator('#journal-count')).toHaveText('1');

  await page.reload();
  await page.waitForFunction(() => window.__ready);
  await expect(page.getByRole('heading', { name: 'The Warden falls', exact: true })).toBeVisible();
  await expect(page.locator('#interaction')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Start a new journey' })).toBeVisible();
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
  await expect(page.getByRole('button', { name: 'Practice sparring', exact: true })).toBeVisible();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.getByRole('button', { name: 'Practice sparring', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'Parry', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(844);
  await open(page, '?scene=1');
  const place = (await page.locator('.viewport').boundingBox())!;
  const chapter = (await page.locator('.chapter').boundingBox())!;
  const start = { x: place.x + place.width * .36, y: chapter.y - 24, id: 0 };
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...start, x: start.x + 52, y: start.y - 38 }] });
  const joystick = page.locator('#joystick');
  await expect(joystick).toBeVisible();
  await expect(page.getByRole('button', { name: 'Speak to Imral', exact: true })).toBeVisible();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...start, x: start.x + 86, y: start.y - 56 }] });
  await expect(joystick).toHaveClass(/\bsprinting\b/);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...start, x: start.x + 32, y: start.y - 24 }] });
  await expect(joystick).not.toHaveClass(/\bsprinting\b/);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(joystick).toBeHidden();
  await open(page, '?scene=9');
  await expect(page.getByRole('button', { name: 'Say "Combustion!"' })).toBeHidden();
  await page.getByRole('button', { name: 'Choices', exact: true }).tap();
  await page.getByRole('button', { name: 'Say "Combustion!"' }).tap();
  await expect(page.getByText('Casting…', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '"Combustion!"' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Move down' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await context.close();
});
