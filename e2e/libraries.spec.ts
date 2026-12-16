import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeText, createProject, launchApp, openScript, projectRoot } from './app';

const tile = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${color}"/></svg>`;

const GAME = `# pyrite: sprite=Pyro
import leaderboard
import text
import tilemap
import ui

@when_flag_clicked
def start():
    hide()
    tilemap.begin(40)
    for i in range(12):
        tilemap.add_row("#.#.#.#.#.#.#.#.#.")
        tilemap.add_row(".#.#.#.#.#.#.#.#.#")
    tilemap.look_at(370, 190)
    tilemap.draw()
    text.draw("The quick brown fox!", -230, 160)
    leaderboard.submit_as("ANN", 120)
    leaderboard.submit_as("BOB", 4500)
    leaderboard.draw(0, 120)
    ui.bar(0, 60, 200, 16, 0.6, "#c0392b")
    ui.add_item("Play")
    ui.add_item("How to play")
    print("chose", ui.choose(0, 10))
`;

test('the libraries draw a scene, and their code can be read', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Libraries');
  const root = await projectRoot(page);
  mkdirSync(join(root, 'assets'), { recursive: true });
  writeFileSync(join(root, 'assets/wall.svg'), tile('#4a5a78'));
  writeFileSync(join(root, 'assets/floor.svg'), tile('#39465e'));
  const path = join(root, 'sprites/Pyro/sprite.json');
  const sprite = JSON.parse(readFileSync(path, 'utf8'));
  const costume = (name: string, file: string) => ({ name, file, rotationCenterX: 20, rotationCenterY: 20 });
  sprite.costumes.push(costume('tile #', 'assets/wall.svg'), costume('tile .', 'assets/floor.svg'));
  writeFileSync(path, JSON.stringify(sprite));
  writeFileSync(join(root, 'scripts/pyro.py'), GAME);
  await openScript(page);
  await expect.poll(() => codeText(page)).toContain('import leaderboard');

  await page.keyboard.press('F5');
  await page.getByRole('tab', { name: 'Output' }).click();
  const output = page.getByTestId('output');
  await expect(output).toContainText('Running');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: test.info().outputPath('libraries.png') });
  await page
    .frameLocator('iframe')
    .locator('canvas')
    .first()
    .click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ArrowDown', { delay: 150 });
  await page.keyboard.press('Space', { delay: 150 });
  await expect(output).toContainText('chose 1');

  await page.getByText('tilemap', { exact: true }).first().click();
  await page.keyboard.press('F12');
  await expect(page.getByRole('tab', { name: 'tilemap.py' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('editor-area')).toContainText('This library comes with Pyrite');
  await page.locator('[data-testid=code-editor] .view-lines').click();
  await page.keyboard.type('zzz');
  expect(await codeText(page)).not.toContain('zzz');
  await page.screenshot({ path: test.info().outputPath('library-code.png') });
  await app.close();
});
