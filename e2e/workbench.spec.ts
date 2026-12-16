import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createProject, launchApp, openScript, projectRoot, typeAtEnd } from './app';

const widthOf = async (l: Locator) => (await l.boundingBox())!.width;
const heightOf = async (l: Locator) => (await l.boundingBox())!.height;

async function drag(page: Page, handle: Locator, dx: number, dy: number) {
  const box = (await handle.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.up();
}

// Puts the pointer over something that scrolls and turns the wheel.
async function wheelMoves(page: Page, over: Locator, read: () => Promise<number>, axis: 'x' | 'y' = 'y') {
  const before = await read();
  const box = (await over.boundingBox())!;
  await page.mouse.move(box.x + Math.min(box.width / 2, 200), box.y + box.height / 2);
  await page.mouse.wheel(axis === 'x' ? 200 : 0, axis === 'y' ? 200 : 0);
  await expect.poll(read).not.toBe(before);
}

// The element that scrolls around or inside a panel.
const scrollTop = (l: Locator) => () =>
  l.evaluate((el) => {
    const all = [el, ...el.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 1 && e.clientHeight);
    return Math.max(...all.map((e) => e.scrollTop), 0);
  });

test('panels resize, close and come back', async () => {
  const { app, page, userData } = await launchApp();
  await createProject(page);
  const project = page.getByTestId('project-panel');
  const bottom = page.getByTestId('bottom-panel');
  const preview = page.getByTestId('preview-panel');
  const handle = (name: string) => page.getByRole('separator', { name: `Resize the ${name}`, exact: true });

  await drag(page, handle('project panel'), 80, 0);
  expect(await widthOf(project)).toBeCloseTo(320, -1);
  await drag(page, handle('bottom panel'), 0, -100);
  expect(await heightOf(bottom)).toBeCloseTo(300, -1);
  // Dragging over the game's own frame mustn't lose the pointer.
  await drag(page, handle('preview and inspector'), 60, 0);
  expect(await widthOf(preview)).toBeCloseTo(260, -1);
  await drag(page, handle('preview and inspector'), -200, 0);
  expect(await widthOf(preview)).toBeCloseTo(460, -1);
  await drag(page, handle('preview'), 0, 90);
  expect(await heightOf(preview)).toBeCloseTo(370, -1);

  // After letting go, moving the pointer changes nothing.
  const settled = await widthOf(preview);
  await page.mouse.move(300, 300);
  expect(await widthOf(preview)).toBe(settled);

  await handle('project panel').dblclick();
  expect(await widthOf(project)).toBeCloseTo(240, -1);

  // Dragged far enough, the panel closes. Dragged back, it opens.
  await drag(page, handle('project panel'), -220, 0);
  await expect(project).toBeHidden();
  await drag(page, handle('project panel'), 260, 0);
  await expect(project).toBeVisible();

  for (const [keys, panel] of [
    ['Control+b', project],
    ['Control+j', bottom],
    ['Control+Alt+b', preview],
  ] as const) {
    await page.keyboard.press(keys);
    await expect(panel).toBeHidden();
    await page.keyboard.press(keys);
    await expect(panel).toBeVisible();
  }
  await page.getByRole('button', { name: /^Bottom panel/ }).click();
  await expect(bottom).toBeHidden();

  // In the smallest window everything still fits, and the editor stays usable.
  await page.getByRole('button', { name: /^Bottom panel/ }).click();
  await page.setViewportSize({ width: 900, height: 600 });
  const area = (await page.getByTestId('editor-area').boundingBox())!;
  expect(area.width).toBeGreaterThanOrEqual(360);
  expect(area.height).toBeGreaterThanOrEqual(180);
  const right = (await preview.boundingBox())!;
  expect(right.x + right.width).toBeLessThanOrEqual(900);
  await page.screenshot({ path: test.info().outputPath('small.png') });

  // The layout is still there after a restart.
  await page.setViewportSize({ width: 1280, height: 800 });
  const kept = Math.round(await widthOf(preview));
  await app.close();
  const again = await launchApp({ userData });
  await again.page
    .getByRole('list', { name: 'Recent projects' })
    .getByRole('button', { name: /MyGame/ })
    .click();
  await again.page.getByTestId('preview-panel').waitFor();
  expect(Math.round(await widthOf(again.page.getByTestId('preview-panel')))).toBe(kept);
  await again.app.close();
});

test('the mouse wheel scrolls everything that is longer than its panel', async () => {
  const { app, page } = await launchApp();
  await page.setViewportSize({ width: 900, height: 600 });
  // The main page first.
  const form = page.locator('section', { has: page.getByRole('heading', { name: 'New project' }) }).last();
  await wheelMoves(page, form, scrollTop(form));
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Learn' }).click();

  await page.keyboard.press('Control+,');
  await page.getByTestId('settings-dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Projects' }).click();

  await page.getByRole('radio', { name: '3D Sector' }).click();
  await createProject(page);
  const tree = page.getByTestId('project-panel');
  await page.getByRole('treeitem', { name: /^Assets/ }).click();
  await wheelMoves(page, tree, scrollTop(tree));

  await page.getByRole('treeitem', { name: 'Game', exact: true }).click();
  const inspector = page.getByTestId('inspector-panel');
  await wheelMoves(page, inspector, scrollTop(inspector));

  await page.keyboard.press('F5');
  await expect(page.getByTestId('output')).toContainText('Running', { timeout: 30_000 });
  await page.getByRole('tab', { name: 'Variables' }).click();
  const list = page.getByRole('tabpanel');
  await expect.poll(() => list.getByRole('row').count()).toBeGreaterThan(20);
  await wheelMoves(page, list, () =>
    list.evaluate((el) => [el, ...el.querySelectorAll('*')].reduce((sum, e) => sum + e.scrollTop, 0)),
  );
  await page.keyboard.press('Shift+F5');

  await openScript(page, 'player.py');
  const firstLine = () =>
    page
      .locator('[data-testid=code-editor] .line-numbers')
      .allInnerTexts()
      .then((all) => Math.min(...all.map(Number)));
  await wheelMoves(page, page.getByTestId('code-editor'), firstLine);

  // Blocks: the wheel moves the canvas, and with Ctrl it zooms.
  await page.keyboard.press('Control+Shift+B');
  await page.keyboard.press('Control+Shift+B');
  const blocks = page.getByTestId('blocks-editor');
  await blocks.locator('.blocklyDraggable').first().waitFor();
  const block = blocks.locator('.blocklySvg .blocklyBlockCanvas .blocklyDraggable').first();
  const top = async () => (await block.boundingBox())!.y;
  const height = async () => (await block.boundingBox())!.height;
  const at = await top();
  const box = (await blocks.boundingBox())!;
  await page.mouse.move(box.x + box.width - 60, box.y + box.height - 60);
  await page.mouse.wheel(0, 150);
  await expect.poll(top).toBeLessThan(at - 50);
  const normal = await height();
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -200);
  await page.keyboard.up('Control');
  await expect.poll(height).toBeGreaterThan(normal * 1.05);

  // More tabs than fit: the wheel moves the strip.
  for (const name of ['enemies.py', 'hud.py', 'main.py']) await page.getByRole('treeitem', { name }).last().dblclick();
  await page.setViewportSize({ width: 900, height: 600 });
  const strip = page.getByRole('tablist', { name: 'Open files' });
  const left = () => strip.evaluate((el) => el.scrollLeft);
  await page.evaluate(() => document.querySelector('[role=tablist][aria-label="Open files"]')!.scrollTo(0, 0));
  if (await strip.evaluate((el) => el.scrollWidth > el.clientWidth)) await wheelMoves(page, strip, left);
  await app.close();
});

test('output scrolls, and follows new lines only from the end', async () => {
  const { app, page } = await launchApp();
  await createProject(page);
  await openScript(page);
  await page.locator('[data-testid=code-editor] .view-lines').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(
    '# pyrite: sprite=Pyro\n@when_flag_clicked\ndef start():\nfor i in range(200):\nprint(i)\n',
    { delay: 20 },
  );
  await page.keyboard.press('F5');
  const output = page.getByTestId('output');
  await expect(output).toContainText('199', { timeout: 20_000 });
  const read = scrollTop(page.getByTestId('bottom-panel'));
  expect(await read()).toBeGreaterThan(100);
  const box = (await output.boundingBox())!;
  await page.mouse.move(box.x + 100, box.y + 40);
  await page.mouse.wheel(0, -400);
  const end = await read();
  await expect.poll(read).toBeLessThanOrEqual(end);
  await app.close();
});

test('commands and files are found by typing', async () => {
  const { app, page } = await launchApp();
  await createProject(page);
  await page.getByRole('button', { name: /^Commands/ }).click();
  const palette = page.getByTestId('palette');
  await page.keyboard.type('bottom');
  await page.screenshot({ path: test.info().outputPath('palette.png') });
  await page.keyboard.press('Enter');
  await expect(palette).toBeHidden();
  await expect(page.getByTestId('bottom-panel')).toBeHidden();

  await page.keyboard.press('Control+p');
  await page.keyboard.type('pyro.py');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('tab', { name: 'pyro.py' })).toBeVisible();

  // Ctrl+W closes the tab and not the window, and Ctrl+R does not reload the page.
  await page.locator('[data-testid=code-editor] .view-lines').waitFor();
  await page.keyboard.press('Control+r');
  await expect(page.getByRole('tab', { name: 'pyro.py' })).toBeVisible();
  await page.keyboard.press('Control+w');
  await expect(page.getByRole('tab', { name: 'pyro.py' })).toBeHidden();
  await expect(page.getByTestId('project-panel')).toBeVisible();

  await page.keyboard.press('Control+Shift+p');
  await page.keyboard.type('add sprite');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('name-dialog')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.keyboard.press('F1');
  await expect(page.getByRole('dialog', { name: 'Help' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Everything can be drawn larger, and back.
  await page.keyboard.press('Control+=');
  const zoom = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.getZoomFactor());
  await expect.poll(zoom).toBeCloseTo(1.1);
  await page.keyboard.press('Control+0');
  await expect.poll(zoom).toBeCloseTo(1);
  await app.close();
});

test('numbers in Settings can be typed', async () => {
  const { app, page } = await launchApp();
  await page.keyboard.press('Control+,');
  const size = page.getByLabel('Editor font size');
  await size.fill('');
  await size.pressSequentially('16');
  await size.press('Enter');
  const settings = () => page.evaluate(() => window.pyrite.invoke('settings:get'));
  await expect.poll(async () => (await settings()).editorFontSize).toBe(16);
  await app.close();
});

const closeWindow = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());

test('closing the window saves what is open', async () => {
  const { app, page } = await launchApp();
  await createProject(page);
  const root = await projectRoot(page);
  await openScript(page);
  await typeAtEnd(page, '# last words');
  const done = app.waitForEvent('close');
  await closeWindow(app);
  await done;
  expect(readFileSync(join(root, 'scripts/pyro.py'), 'utf8')).toContain('# last words');
});

test('a variable the script shows appears over the game', async () => {
  const { app, page } = await launchApp();
  await createProject(page);
  const script = '# pyrite: sprite=Pyro\n\nscore = 7\n\n@when_flag_clicked\ndef play():\n    show_variable("score")\n';
  await page.evaluate((text) => window.pyrite.invoke('project:writeText', 'scripts/score.py', text), script);
  await expect(page.getByRole('treeitem', { name: /score\.py/ })).toBeVisible();
  await page.keyboard.press('F5');
  await expect(page.frameLocator('iframe').getByText('score', { exact: true })).toBeVisible({ timeout: 15_000 });
  await app.close();
});

test('a sprite can be added with only the keyboard', async () => {
  const { app, page } = await launchApp();
  await createProject(page);
  await page.getByRole('button', { name: 'Add to project' }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Coin');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('treeitem', { name: 'Coin', exact: true })).toBeVisible();
  await app.close();
});

test('a file that cannot be saved keeps the window open', async () => {
  const { app, page } = await launchApp();
  await createProject(page);
  await openScript(page);
  await typeAtEnd(page, '# precious');
  await app.evaluate(({ ipcMain, dialog }) => {
    ipcMain.removeHandler('project:writeText');
    ipcMain.handle('project:writeText', () => {
      throw new Error('the disk is full');
    });
    dialog.showMessageBox = () => Promise.resolve({ response: 0, checkboxChecked: false });
  });
  await closeWindow(app);
  await expect(page.getByText(/the disk is full/)).toBeVisible();
  // Going to the main page would lose the text just the same.
  await page.getByRole('button', { name: 'Close the project and go to the main page' }).click();
  await expect(page.getByRole('tab', { name: /pyro\.py/ })).toBeVisible();
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = () => Promise.resolve({ response: 1, checkboxChecked: false });
  });
  const done = app.waitForEvent('close');
  await closeWindow(app);
  await done;
});

test('a project opened from Explorer goes to the running window', async () => {
  const { app, page, userData } = await launchApp();
  await createProject(page, 'First');
  const first = await projectRoot(page);
  await page.getByRole('button', { name: 'Close the project and go to the main page' }).click();
  await createProject(page, 'Second');
  await openScript(page);
  await typeAtEnd(page, '# in second');
  const second = await projectRoot(page);

  const exe = await app.evaluate(() => process.execPath);
  const env = { ...process.env, PYRITE_USER_DATA: userData };
  const copy = spawn(exe, [resolve(__dirname, '..'), join(first, 'First.pyrite')], { env });
  await new Promise((done) => copy.on('exit', done));
  await expect(page.getByText('First', { exact: true })).toBeVisible();
  // What was open is saved first.
  expect(readFileSync(join(second, 'scripts/pyro.py'), 'utf8')).toContain('# in second');
  await app.close();
});

test("news is marked after an update, and the main page shows what's new", async () => {
  const { app, page, userData } = await launchApp();
  await expect(page.getByTestId('version')).toHaveText(/^Pyrite \d+\.\d+\.\d+$/);
  await app.close();
  const file = join(userData, 'settings.json');
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), lastVersion: '0.0.1' }));
  const again = await launchApp({ userData });
  await expect(again.page.getByRole('img', { name: 'updated' })).toBeVisible();
  await again.page.getByRole('button', { name: /What's new/ }).click();
  await expect(again.page.getByRole('heading', { name: '0.1.0', exact: true })).toBeVisible();
  if (!process.env['PYRITE_EXE'])
    await expect(again.page.getByText('This copy runs from its source code')).toBeVisible();
  await again.page.screenshot({ path: test.info().outputPath('news.png') });
  await again.app.close();
});
