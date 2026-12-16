import { expect, test, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeText, createProject, launchApp, openScript, projectRoot, typeAtEnd } from './app';

const problems = (page: Page) => page.getByTestId('problems');

const word = (page: Page, text: string) =>
  page.locator('[data-testid=code-editor] .view-line span span', { hasText: new RegExp(`^${text}$`) }).first();

// Creates a project whose Pyro script is `source`, and opens it.
async function projectWith(name: string, source: string) {
  const launched = await launchApp();
  await createProject(launched.page, name);
  const root = await projectRoot(launched.page);
  writeFileSync(join(root, 'scripts/pyro.py'), source);
  await openScript(launched.page);
  await expect.poll(() => codeText(launched.page)).toContain(source.split('\n')[1] ?? '');
  return { ...launched, root };
}

test('shows problems as you type and fixes a typo with a quick fix', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Typo');
  await openScript(page);
  await expect(page.getByTestId('status-bar')).toContainText('No problems');

  await typeAtEnd(page, 'mvoe(5)');
  await expect(problems(page)).toContainText('mvoe');
  await expect(problems(page)).toContainText('Did you mean "move"?');
  await expect(page.getByTestId('status-bar')).toContainText('1 error');

  await problems(page).getByRole('button', { name: /mvoe/ }).click();
  // Clicking a problem moves the cursor to it in the editor.
  await expect(page.locator('[data-testid=code-editor] .monaco-editor.focused')).toBeVisible();
  await page.keyboard.press('Control+.');
  await page.getByText('Change to move').click();
  await expect.poll(() => codeText(page)).toContain('move(5)');
  await expect(page.getByTestId('status-bar')).toContainText('No problems');
  await app.close();
});

test('completes blocks with their inputs and explains them on hover', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Helper');
  await openScript(page);

  await typeAtEnd(page, '\n    go_to_x');
  await expect(page.locator('.suggest-widget')).toContainText('go_to_xy');
  await page.keyboard.press('Enter');
  await expect.poll(() => codeText(page)).toContain('go_to_xy(0, 0)');

  await word(page, 'say_for_secs').hover();
  const hover = page.locator('.monaco-hover:not(.hidden)');
  await expect(hover).toContainText('say_for_secs(message, secs)');
  await expect(hover.locator('img[alt="Scratch block"]')).toBeVisible();
  await app.close();
});

test('renames a function everywhere it is used with F2', async () => {
  const source = [
    '# pyrite: sprite=Pyro',
    'def jump():',
    '    change_y_by(10)',
    '',
    '@when_key_pressed("space")',
    'def hop():',
    '    jump()',
    '',
  ].join('\n');
  const { app, page, root } = await projectWith('Renamer', source);
  await expect(page.getByTestId('status-bar')).toContainText('No problems');

  await word(page, 'jump').click();
  await page.keyboard.press('F2');
  const input = page.locator('.rename-box input');
  await input.fill('leap');
  await input.press('Enter');
  await expect.poll(() => codeText(page)).toContain('def leap():');
  expect(await codeText(page)).toContain('    leap()');
  await page.keyboard.press('Control+s');
  await expect.poll(() => readFileSync(join(root, 'scripts/pyro.py'), 'utf8')).toContain('    leap()');
  await app.close();
});

test('formats the document in the canonical style', async () => {
  const { app, page } = await projectWith('Formatter', '# pyrite: sprite=Pyro\nspeed=4*(2+1)\n');
  await word(page, 'speed').click();
  await page.keyboard.press('Shift+Alt+F');
  await expect.poll(() => codeText(page)).toContain('speed = 4 * (2 + 1)');
  await app.close();
});
