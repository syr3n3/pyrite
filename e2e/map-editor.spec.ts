import { expect, test, type Page } from '@playwright/test';
import { createProject, launchApp } from './app';

const LEVEL = '1-ember-keep.map';

const read = (page: Page, path = `levels/${LEVEL}`) =>
  page.evaluate((p) => window.pyrite.invoke('project:readText', p), path);

// The middle of a cell on the screen.
async function cell(page: Page, column: number, row: number): Promise<[number, number]> {
  const canvas = page.getByTestId('map-canvas');
  const box = (await canvas.boundingBox())!;
  const columns = 18;
  const size = box.width / columns;
  return [box.x + (column + 0.5) * size, box.y + (row + 0.5) * size];
}

test('a level can be drawn, checked, played from a cell and saved', async () => {
  const { app, page } = await launchApp();
  await page.getByRole('radio', { name: '3D Sector' }).click();
  await createProject(page, 'Keep');
  await page.getByRole('treeitem', { name: LEVEL }).dblclick();
  const checks = page.getByTestId('map-checks');
  await expect(checks).toContainText('This level can be finished.');
  await page.getByRole('button', { name: 'Fit to window' }).click();
  await page.screenshot({ path: test.info().outputPath('map.png') });
  await expect(page.getByTestId('status-bar')).toContainText(/\d+ wall costumes/);

  // The map is a drawing, so it has to be drawn again in the other theme's colours.
  const corner = () =>
    page
      .getByTestId('map-canvas')
      .evaluate((el: HTMLCanvasElement) => [...el.getContext('2d')!.getImageData(3, 3, 1, 1).data]);
  const colour = await corner();
  await page.getByRole('button', { name: /^Switch to (light|dark) theme$/ }).click();
  await expect.poll(corner).not.toEqual(colour);

  // Blocking the only door out makes the level impossible, and the checks say so.
  await page.getByRole('radio', { name: /Rock/ }).click();
  const door = await cell(page, 9, 12);
  await page.mouse.click(...door);
  await expect(checks).not.toContainText('This level can be finished.');
  await page.screenshot({ path: test.info().outputPath('blocked.png') });
  await page.keyboard.press('Control+z');
  await expect(checks).toContainText('This level can be finished.');

  // One stroke over several cells is one undo step, and the map returns to just what it was.
  const before = await read(page);
  await page.keyboard.press('e');
  await page.mouse.move(...(await cell(page, 1, 1)));
  await page.mouse.down();
  await page.mouse.move(...(await cell(page, 4, 1)), { steps: 6 });
  await page.mouse.up();
  await page.keyboard.press('Control+s');
  await expect.poll(() => read(page)).not.toBe(before);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+s');
  await expect.poll(() => read(page)).toBe(before);

  // Place a thing, then drag it half a cell.
  await page.keyboard.press('t');
  await page.getByRole('button', { name: 'medkit', exact: true }).click();
  await page.mouse.click(...(await cell(page, 2, 2)));
  const [x, y] = await cell(page, 2, 2);
  await page.mouse.move(x, y);
  await page.mouse.down();
  const [x2] = await cell(page, 3, 2);
  await page.mouse.move((x + x2) / 2 + 6, y, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.press('Control+s');
  await expect.poll(() => read(page)).toMatch(/medkit [23] 2 offset=-?\d+,0/);

  // Ctrl and the wheel zoom; the wheel alone scrolls.
  const canvas = page.getByTestId('map-canvas');
  const width = (await canvas.boundingBox())!.width;
  const middle = await cell(page, 9, 8);
  await page.mouse.move(...middle);
  await page.keyboard.down('Control');
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect.poll(async () => (await canvas.boundingBox())!.width).toBeGreaterThan(width * 1.5);
  // Zooming keeps the cell under the pointer where it is.
  const [zoomedX, zoomedY] = await cell(page, 9, 8);
  expect(Math.hypot(zoomedX - middle[0], zoomedY - middle[1])).toBeLessThan(25);
  const scroller = page.getByTestId('map-scroller');
  const top = await scroller.evaluate((el) => el.scrollTop);
  await page.mouse.wheel(0, 120);
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(top);
  await page.getByRole('button', { name: 'Fit to window' }).click();

  // Start next to the exit, behind the key door.
  await page.keyboard.press('p');
  await page.mouse.click(...(await cell(page, 9, 13)));
  await expect(page.getByTestId('output')).toContainText('Running', { timeout: 30_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: test.info().outputPath('play-from.png') });
  await page.keyboard.press('Shift+F5');

  await page.getByRole('button', { name: 'Add to project' }).click();
  await page.getByRole('menuitem', { name: '3D level...' }).click();
  await page.getByLabel('Name', { exact: true }).fill('The Crypt');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByRole('tab', { name: /4-the-crypt\.map/ })).toBeVisible();
  await expect(checks).toContainText('This level can be finished.');
  expect(await read(page, 'levels/4-the-crypt.map')).toContain('name: The Crypt');
  await page.screenshot({ path: test.info().outputPath('new-level.png') });
  await app.close();
});
