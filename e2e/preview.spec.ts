import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeText, createProject, launchApp, openScript, projectRoot } from './app';

const GAME = `# pyrite: sprite=Pyro
score = 0
items = [10, 20]


@when_flag_clicked
def start():
    global score
    for i in range(3):
        score += 1
        print(f"tick {score}")
    n = 5
    say(items[n])
`;

test('Play runs the game, streams print output, variables and timings, and Stop stops it', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Runner');
  const root = await projectRoot(page);
  writeFileSync(join(root, 'scripts/pyro.py'), GAME);
  await openScript(page);
  await expect.poll(() => codeText(page)).toContain('tick {score}');

  await page.keyboard.press('F5');
  const output = page.getByTestId('output');
  await expect(output).toContainText(/Built in \d+ ms/);
  await expect(output).toContainText('tick 1');
  await expect(output).toContainText('tick 3');

  // Runtime checks are on by default, so the bad read is reported with its line.
  await expect(output).toContainText('Position 5 is outside the list "items"');
  await output.getByRole('button', { name: 'scripts/pyro.py:13' }).click();
  await expect(page.locator('[data-testid=code-editor] .monaco-editor.focused')).toBeVisible();

  await page.getByRole('tab', { name: 'Variables' }).click();
  const variables = page.getByTestId('variables');
  await expect(variables).toContainText('score');
  await expect(variables.getByRole('row', { name: /score/ })).toContainText('3');
  await expect(variables.getByRole('row', { name: /items/ })).toContainText('[10, 20]');

  await page.getByRole('tab', { name: 'Performance' }).click();
  await expect(page.getByTestId('performance')).toContainText('fps');

  // Every script has finished, but the game still answers input until it is stopped.
  await expect(page.getByRole('button', { name: 'Stop (Shift+F5)' })).toBeEnabled();
  await page.keyboard.press('Shift+F5');
  await expect(page.getByRole('button', { name: 'Stop (Shift+F5)' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Play (F5)' })).toBeEnabled();
  await app.close();
});

test('a build error goes to Output and nothing runs', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Broken');
  const root = await projectRoot(page);
  writeFileSync(join(root, 'scripts/pyro.py'), '# pyrite: sprite=Pyro\nmvoe(1)\n');
  await openScript(page);
  await expect.poll(() => codeText(page)).toContain('mvoe');

  await page.getByRole('button', { name: 'Play (F5)' }).click();
  const output = page.getByTestId('output');
  await expect(output).toContainText('Build failed with 1 error.');
  await expect(output).toContainText('mvoe');
  await expect(page.getByRole('button', { name: 'Stop (Shift+F5)' })).toBeDisabled();
  await app.close();
});

test('the stage commands a sprite and waits for it', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Commands');
  const root = await projectRoot(page);
  writeFileSync(
    join(root, 'scripts/pyro.py'),
    `# pyrite: sprite=Pyro
hp: Local[int] = 10


def hurt(amount):
    global hp
    hp -= amount
`,
  );
  // Two scripts give the same command in the same frame. Neither may be lost.
  writeFileSync(
    join(root, 'scripts/boss.py'),
    `# pyrite: stage
@when_flag_clicked
def first():
    Pyro.hurt(1)


@when_flag_clicked
def second():
    Pyro.hurt(1)
    wait(0.2)
    reach = 20
    Pyro.x = reach * 2
    Pyro.x += 2
    Pyro.var("hp", Pyro.var("hp") * 10)
    print(f"x {Pyro.x} hp {Pyro.var('hp')}")
`,
  );
  await openScript(page);
  await expect.poll(() => codeText(page)).toContain('def hurt');
  await page.keyboard.press('F5');
  await expect(page.getByTestId('output')).toContainText('x 42 hp 80');
  await app.close();
});
