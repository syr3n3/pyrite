import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createProject, launchApp, openScript, projectRoot, typeAtEnd } from './app';

test('making an animation and playing it from code', async () => {
  const { app, page } = await launchApp();
  await page.getByRole('radio', { name: '2D Platformer' }).click();
  await createProject(page, 'Animated');
  const root = await projectRoot(page);
  const hero = () => JSON.parse(readFileSync(join(root, 'sprites/Hero/sprite.json'), 'utf8'));

  await page.getByRole('treeitem', { name: 'Hero', exact: true }).first().click();
  const inspector = page.getByTestId('inspector-panel');
  // The template's hero comes with its own.
  await expect(inspector).toContainText('hero-run');
  const wave = () => hero().animations.find((a: { name: string }) => a.name === 'wave');
  await inspector.getByRole('button', { name: 'Add an animation' }).click();
  await inspector.getByLabel('Animation name').fill('wave');
  await inspector.getByLabel('Animation name').press('Enter');
  await inspector.getByLabel('Add a frame').selectOption('hero-idle-2');
  await inspector.getByLabel('Frames per second').fill('10');
  const frames = inspector.getByRole('list', { name: 'Frames' });
  await expect(frames.getByRole('listitem')).toHaveCount(2);
  await expect.poll(wave).toEqual({ name: 'wave', frames: ['hero-idle-1', 'hero-idle-2'], fps: 10, mode: 'loop' });

  // Frames can be put in another order and taken out.
  await frames.getByRole('listitem').first().hover();
  await inspector.getByRole('button', { name: 'Move frame 1 later' }).click();
  await expect.poll(() => wave().frames).toEqual(['hero-idle-2', 'hero-idle-1']);
  await inspector.getByLabel('Plays').selectOption('once');
  await expect(inspector.getByText('Stops on the last frame')).toBeVisible();

  // The name is offered in code, and the game builds with it.
  await openScript(page, 'hero.py');
  // The script ends inside a function, so the new lines start out indented.
  await typeAtEnd(page, '\n\n');
  await page.keyboard.press('Shift+Home');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('@when_animation_finished("');
  await expect(page.locator('.suggest-widget')).toContainText('wave');
  await page.keyboard.press('Escape');
  // Escape before each Enter, so an open suggestion isn't taken instead of a new line.
  for (const line of ['wave")', 'def waved():', '    play_animation("hero-idle")']) {
    await page.keyboard.type(line);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Enter');
  }
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('status-bar')).toContainText('No problems');
  await page.keyboard.press('F5');
  await expect(page.getByTestId('output')).toContainText(/Built in/);

  // Renaming a costume keeps the animation using it.
  const heroRow = page.getByRole('treeitem', { name: 'Hero', exact: true }).first();
  if ((await heroRow.getAttribute('aria-expanded')) === 'false') await heroRow.click();
  await heroRow.press('ArrowRight');
  await page
    .getByRole('treeitem', { name: /^Costumes \d+$/ })
    .first()
    .click();
  await page.getByRole('treeitem', { name: 'hero-idle-2', exact: true }).click();
  await page.keyboard.press('F2');
  const dialog = page.getByTestId('name-dialog');
  await dialog.getByLabel('Name').fill('hero-breathe');
  await dialog.getByRole('button', { name: 'Rename' }).click();
  await expect.poll(() => wave().frames).toEqual(['hero-breathe', 'hero-idle-1']);

  await page.getByRole('treeitem', { name: 'Hero', exact: true }).first().click();
  const waveRow = inspector.getByRole('button', { name: /^wave/ });
  if ((await waveRow.getAttribute('aria-expanded')) === 'false') await waveRow.click();
  await inspector.getByRole('button', { name: 'Delete' }).click();
  await expect.poll(wave).toBeUndefined();
  await app.close();
});
