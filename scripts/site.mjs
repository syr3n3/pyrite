// Makes the website from the guides and the changelog, in out/site.
//   npm run site
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Marked } from 'marked';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'out/site');
const REPO = 'https://github.com/syr3n3/pyrite';
const DOWNLOAD = `${REPO}/releases/latest`;
const read = (path) => readFileSync(join(root, path), 'utf8');
const { version } = JSON.parse(read('package.json'));

// The same sections as the app's help, in src/renderer/help/pages.ts. Titles come from each
// page's first heading.
const SECTIONS = [
  [
    'Tutorials',
    ['tutorial', 'tutorial-platformer', 'tutorial-character', 'tutorial-level', 'tutorial-music', 'tutorial-extension'],
  ],
  [
    'User guide',
    [
      'getting-started',
      'user-guide',
      'language',
      'api',
      'from-scratch',
      '3d-games',
      'exporting',
      'limits',
      'shortcuts',
    ],
  ],
  ['Extension developers', ['extensions']],
];
const titleOf = (id) => /^# (.+)$/m.exec(read(`docs/${id}.md`))?.[1] ?? id;
const GUIDES = SECTIONS.flatMap(([, ids]) => ids.map((id) => [id, titleOf(id)]));
const PAGES = new Set([...GUIDES.map(([id]) => id), 'updates']);

// The same colours as the app, from the same file.
const tokens = read('src/renderer/theme/tokens.css');
const STYLE = `${tokens}
body { margin: 0; background: var(--color-bg-app); color: var(--color-text); font: 16px/1.6 Inter, system-ui, sans-serif; }
a { color: var(--color-accent); }
header { display: flex; flex-wrap: wrap; gap: 4px 20px; align-items: center; padding: 12px 24px; border-bottom: 1px solid var(--color-border); }
header a { color: var(--color-text-muted); text-decoration: none; }
header a:hover, nav a:hover { color: var(--color-text); }
header .name { display: flex; gap: 10px; align-items: center; margin-right: auto; color: var(--color-text); font-weight: 600; }
.home { max-width: 1040px; margin: 0 auto; padding: 56px 24px; text-align: center; }
.home h1 { margin: 0; font-size: clamp(30px, 6vw, 46px); line-height: 1.15; }
.home p { max-width: 620px; margin: 16px auto; color: var(--color-text-muted); font-size: 18px; }
.home .small { font-size: 14px; }
.button { display: inline-block; margin: 8px; padding: 10px 22px; border-radius: var(--radius-lg); background: var(--color-accent); color: var(--color-text-on-accent); font-weight: 600; text-decoration: none; }
.home h2 { margin-top: 56px; }
.games { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 20px; text-align: left; }
.games img { image-rendering: pixelated; }
.games p { margin: 4px 0; font-size: 15px; }
img, video { max-width: 100%; height: auto; border-radius: var(--radius-lg); }
.home > img, video { width: 100%; border: 1px solid var(--color-border); box-sizing: border-box; }
.guide { display: grid; grid-template-columns: 210px minmax(0, 760px); gap: 48px; max-width: 1040px; margin: 0 auto; padding: 32px 24px; }
nav { display: flex; flex-direction: column; gap: 6px; }
nav a { color: var(--color-text-muted); text-decoration: none; }
nav a[aria-current] { color: var(--color-accent); }
nav h2 { margin: 18px 0 2px; color: var(--color-text-muted); font-size: 12px; letter-spacing: 0.04em; text-transform: uppercase; }
nav h2:first-child { margin-top: 0; }
pre { padding: 14px; overflow-x: auto; border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-bg-panel); }
code { font: 0.88em/1.5 'JetBrains Mono', ui-monospace, Consolas, monospace; }
:not(pre) > code { padding: 1px 5px; border-radius: 4px; background: var(--color-bg-raised); }
table { display: block; overflow-x: auto; border-collapse: collapse; }
td, th { padding: 6px 12px; border: 1px solid var(--color-border); text-align: left; }
@media (max-width: 760px) { .guide { grid-template-columns: minmax(0, 1fr); gap: 16px; } }
`;

const slugOf = (html) =>
  html
    .toLowerCase()
    .replace(/<[^>]+>|&[a-z]+;|`/g, '')
    .replace(/[^\p{L}\p{N}_ -]/gu, '')
    .trim()
    .replace(/ /g, '-');

const marked = new Marked({
  gfm: true,
  renderer: {
    heading({ tokens: parts, depth }) {
      const html = this.parser.parseInline(parts);
      return `<h${depth} id="${slugOf(html)}">${html}</h${depth}>\n`;
    },
    link({ href, tokens: parts }) {
      const label = this.parser.parseInline(parts);
      if (href.endsWith('.mp4'))
        return `<video controls preload="metadata" src="${href}" aria-label="${label}"></video>`;
      const guide = /^([\w-]+)\.md(#.+)?$/.exec(href);
      if (!guide) return false;
      const to = PAGES.has(guide[1]) ? `${guide[1]}.html` : `${REPO}/blob/main/docs/${guide[1]}.md`;
      return `<a href="${to}${guide[2] ?? ''}">${label}</a>`;
    },
  },
});

const page = (title, body) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="description" content="Make Scratch games in Python, with blocks and Python side by side.">
    <title>${title}</title>
    <link rel="icon" href="icon.png">
    <link rel="stylesheet" href="style.css">
    <script>if (matchMedia('(prefers-color-scheme: light)').matches) document.documentElement.dataset.theme = 'light';</script>
  </head>
  <body>
    <header>
      <a class="name" href="index.html"><img src="icon.png" width="26" height="26" alt="">Pyrite</a>
      <a href="tutorial.html">Learn</a>
      <a href="updates.html">What's new</a>
      <a href="${REPO}">GitHub</a>
      <a href="${DOWNLOAD}">Download</a>
    </header>
    ${body}
  </body>
</html>
`;

const guidePage = (id, title, text) => {
  const link = (to, name) => `<a href="${to}.html"${to === id ? ' aria-current="page"' : ''}>${name}</a>`;
  const links = [
    ...SECTIONS.map(
      ([name, ids]) => `<h2>${name}</h2>\n${ids.map((to) => link(to, GUIDES.find(([g]) => g === to)[1])).join('\n')}`,
    ),
    link('updates', "What's new"),
  ].join('\n');
  const body = `<div class="guide"><nav aria-label="Guides">${links}</nav><main>${marked.parse(text)}</main></div>`;
  writeFileSync(join(out, `${id}.html`), page(`${title} - Pyrite`, body));
};

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const folder of ['images', 'blocks', 'screenshots'])
  cpSync(join(root, 'docs', folder), join(out, folder), { recursive: true });
cpSync(join(root, 'resources/icon.png'), join(out, 'icon.png'));
writeFileSync(join(out, 'style.css'), STYLE);

for (const [id, title] of GUIDES) guidePage(id, title, read(`docs/${id}.md`));
guidePage('updates', "What's new", read('CHANGELOG.md').replace(/^# .+/, "# What's new"));

// The example games. examples/extensions holds extensions, not games.
const games = readdirSync(join(root, 'examples'))
  .map((id) => [id, readdirSync(join(root, 'examples', id)).find((f) => f.endsWith('.pyrite'))])
  .filter(([, manifest]) => manifest)
  .map(([id, manifest]) => {
    const { title } = JSON.parse(read(`examples/${id}/${manifest}`));
    cpSync(join(root, 'examples', id, 'preview.png'), join(out, `${id}.png`));
    return `<div><img src="${id}.png" alt=""><p><b>${title}</b></p></div>`;
  })
  .reverse()
  .join('\n');
writeFileSync(
  join(out, 'index.html'),
  page(
    'Pyrite - make Scratch games in Python',
    `<main class="home">
      <h1>Make Scratch games in Python</h1>
      <p>Write Python, see it as blocks, and play the game right there in the editor. Then put it on Scratch, on a web page, or in a Windows program.</p>
      <a class="button" href="${DOWNLOAD}">Download for Windows</a>
      <p class="small">Version ${version}. Free and open source. <a href="updates.html">What's new</a></p>
      <img src="images/split.png" alt="The same script as blocks and Python, next to the running game">
      <h2>See the whole thing in four minutes</h2>
      <video controls preload="none" poster="images/editor.png" src="images/tutorial.mp4"></video>
      <p><a href="tutorial.html">The same tutorial in writing</a></p>
      <h2>Games that come with it</h2>
      <div class="games">${games}</div>
    </main>`,
  ),
);
console.warn(`The website is in ${out}`);
