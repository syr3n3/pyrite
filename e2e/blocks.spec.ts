import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeText, createProject, launchApp, openScript, projectRoot } from './app';

const SCRIPT = `# pyrite: sprite=Pyro

score = 0

@when_flag_clicked
def start():
    global score
    move(10)
    score += 1

# Says hello
def greet(name):
    say(name)
`;

const view = (page: Page, name: string) => page.getByRole('radio', { name, exact: true }).click();
const block = (page: Page, text: string) => page.locator('.blocklySvg .blocklyDraggable', { hasText: text });

async function openBlocks(name: string, source = SCRIPT) {
  const { app, page } = await launchApp();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await createProject(page, name);
  const root = await projectRoot(page);
  const file = join(root, 'scripts/pyro.py');
  writeFileSync(file, source);
  await openScript(page);
  await expect.poll(() => codeText(page)).toContain(source.split('\n')[2]);
  await view(page, 'Split');
  await expect(block(page, 'greet').first()).toBeVisible();
  return { app, page, root, file, errors };
}

test('shows a script as blocks and follows the Python', async () => {
  const { app, page, errors } = await openBlocks('Blocks');
  await expect(block(page, 'when').first()).toContainText('flag clicked');
  await page.locator('.monaco-editor').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('    size = ');
  await expect(page.getByTestId('blocks-editor')).toContainText('Fix the error');
  await page.keyboard.type('77');
  await expect(page.getByTestId('blocks-editor')).not.toContainText('Fix the error');
  await expect(block(page, '77').first()).toBeVisible();
  expect(errors).toEqual([]);
  await app.close();
});

test('editing blocks rewrites the Python, and Ctrl+Z takes it back', async () => {
  const { app, page, file, errors } = await openBlocks('Edit blocks');
  // Type a new number into "move 10 steps".
  await page.locator('.blocklyBlockCanvas .blocklyEditableField', { hasText: /^10$/ }).first().click();
  await page.locator('.blocklyHtmlInput').fill('25');
  await page.keyboard.press('Enter');
  await expect.poll(() => codeText(page)).toContain('move(25)');

  // Drag a block from the toolbox under it.
  await page.locator('.blocklyToolboxCategory', { hasText: 'Motion' }).click();
  const source = page.locator('.blocklyFlyout .blocklyDraggable', { hasText: 'turn right' }).first();
  const from = (await source.boundingBox())!;
  const to = (await block(page, 'steps').last().boundingBox())!;
  await page.mouse.move(from.x + 8, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 40, { steps: 5 });
  await page.mouse.move(to.x - 6, to.y + 66, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => codeText(page)).toContain('turn_right(15)');
  await page.keyboard.press('Control+s');
  await expect.poll(() => readFileSync(file, 'utf8')).toContain('    move(25)\n    turn_right(15)\n    score += 1');

  await page.keyboard.press('Control+z');
  await expect.poll(() => codeText(page)).not.toContain('turn_right(15)');
  await expect(block(page, 'turn right')).toHaveCount(0);
  expect(errors).toEqual([]);
  await app.close();
});

test('makes variables and custom blocks', async () => {
  const { app, page, errors } = await openBlocks('Make blocks');
  const dialog = page.getByTestId('name-dialog');
  await page.locator('.blocklyToolboxCategory', { hasText: 'Variables' }).click();
  await page.locator('.blocklyFlyoutButton', { hasText: 'Make a variable' }).first().click();
  await dialog.getByLabel('Name').fill('lives left');
  await expect(dialog).toContainText('with no spaces');
  await dialog.getByLabel('Name').fill('lives');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect.poll(() => codeText(page)).toContain('lives = 0');

  await page.locator('.blocklyToolboxCategory', { hasText: 'My Blocks' }).click();
  await page.locator('.blocklyFlyoutButton', { hasText: 'Make a block' }).click();
  await dialog.getByLabel('Name').fill('explode');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect.poll(() => codeText(page)).toContain('def explode():');
  await expect(page.getByTestId('status-bar')).toContainText('No problems');
  expect(errors).toEqual([]);
  await app.close();
});

test('cycles views and changes the owner', async () => {
  const { app, page } = await openBlocks('Views');
  await page.keyboard.press('Control+Shift+B');
  await expect(page.getByTestId('blocks-editor')).toBeVisible();
  await expect(page.getByTestId('code-editor')).toHaveCount(0);
  await page.keyboard.press('Control+Shift+B');
  await expect(page.getByTestId('blocks-editor')).toHaveCount(0);
  await page.getByLabel('Runs on').selectOption('stage');
  await expect.poll(() => codeText(page)).toContain('# pyrite: stage');
  await app.close();
});

test('remembers where blocks were put, and keeps loose ones', async () => {
  const { app, page, root, file } = await openBlocks('Layout');
  const define = block(page, 'greet').first();
  const before = (await define.boundingBox())!;
  await page.mouse.move(before.x + 30, before.y + 34);
  await page.mouse.down();
  await page.mouse.move(before.x + 90, before.y + 64, { steps: 6 });
  await page.mouse.up();
  // Pull "say name" off and leave it on the canvas: it's no longer part of the program.
  const say = (await block(page, 'say').last().boundingBox())!;
  await page.mouse.move(say.x + 8, say.y + 8);
  await page.mouse.down();
  await page.mouse.move(say.x - 60, say.y + 110, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => codeText(page)).toContain('def greet(name):\n    pass');
  const layoutFile = join(root, 'scripts/.layout/pyro.json');
  const layout = () => JSON.parse(existsSync(layoutFile) ? readFileSync(layoutFile, 'utf8') : '{}');
  await expect.poll(() => layout().loose?.length).toBe(1);
  const moved = (await define.boundingBox())!;
  await page.keyboard.press('Control+s');
  await expect.poll(() => readFileSync(file, 'utf8')).toContain('def greet(name):\n    pass');

  await view(page, 'Python');
  await view(page, 'Split');
  await expect(block(page, 'say').first()).toBeVisible();
  const after = (await define.boundingBox())!;
  expect(after.x - moved.x).toBeLessThan(80);
  expect(layout().positions['def greet'].x).toBeGreaterThan(80);
  await app.close();
});
