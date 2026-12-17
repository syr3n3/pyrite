import { Marked } from 'marked';
import changelog from '../../../CHANGELOG.md?raw';

// The files in docs/ are the help pages, so the app, GitHub and the website all show the same
// text. Pictures are bundled with the app and work offline.

const TEXTS = import.meta.glob<string>('../../../docs/*.md', { query: '?raw', import: 'default', eager: true });
const PICTURES = import.meta.glob<string>('../../../docs/{images,blocks,screenshots}/*.{png,svg,webp,mp4}', {
  query: '?url',
  import: 'default',
  eager: true,
});

export interface HelpPage {
  id: string;
  title: string;
  text: string;
  section: string;
}

// The same list as the website's, in scripts/site.mjs.
export const HELP_SECTIONS: readonly { name: string; pages: readonly string[] }[] = [
  {
    name: 'Tutorials',
    pages: [
      'tutorial',
      'tutorial-platformer',
      'tutorial-character',
      'tutorial-level',
      'tutorial-music',
      'tutorial-extension',
    ],
  },
  {
    name: 'User guide',
    pages: [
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
  },
  { name: 'Extension developers', pages: ['extensions'] },
];

const titleOf = (text: string) => /^# (.+)$/m.exec(text)?.[1] ?? '';

export const HELP_PAGES: readonly HelpPage[] = [
  ...HELP_SECTIONS.flatMap(({ name, pages }) =>
    pages.flatMap((id): HelpPage[] => {
      const text = TEXTS[`../../../docs/${id}.md`];
      return text ? [{ id, title: titleOf(text), text, section: name }] : [];
    }),
  ),
  { id: 'whats-new', title: "What's new", text: changelog, section: '' },
];

export const slugOf = (heading: string): string =>
  heading
    .toLowerCase()
    .replace(/<[^>]+>|&[a-z]+;|`/g, '')
    .replace(/[^\p{L}\p{N}_ -]/gu, '')
    .trim()
    .replace(/ /g, '-');

const marked = new Marked({
  gfm: true,
  renderer: {
    heading({ tokens, depth }) {
      const html = this.parser.parseInline(tokens);
      return `<h${depth} id="${slugOf(html)}">${html}</h${depth}>\n`;
    },
    // A video is a plain link on GitHub, and plays in the page here.
    link({ href, tokens }) {
      const label = this.parser.parseInline(tokens);
      if (!href.endsWith('.mp4')) return false;
      return `<video controls preload="metadata" src="${PICTURES[`../../../docs/${href}`] ?? ''}" aria-label="${label}"></video>`;
    },
    image({ href, text }) {
      // Screenshots come in both themes; the one matching Pyrite's shows.
      const themed = /^(screenshots\/.+)-light\.png$/.exec(href);
      if (themed) {
        return (['light', 'dark'] as const)
          .map((theme) => {
            const src = PICTURES[`../../../docs/${themed[1]}-${theme}.png`] ?? '';
            return `<img src="${src}" alt="${text}" data-shot="${theme}" loading="lazy">`;
          })
          .join('');
      }
      return `<img src="${PICTURES[`../../../docs/${href}`] ?? ''}" alt="${text}" loading="lazy">`;
    },
  },
});

// Only Pyrite's own files are shown, so their HTML can be trusted.
export const htmlOf = (text: string): string => marked.parse(text, { async: false });

export interface HelpMatch {
  page: HelpPage;
  heading: string;
  line: string;
}

// Every line with all the words, at most a few for each page.
export function searchHelp(query: string): HelpMatch[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return HELP_PAGES.flatMap((page) => {
    let heading = '';
    const found: HelpMatch[] = [];
    for (const raw of page.text.split('\n')) {
      const title = /^#{1,6} (.+)$/.exec(raw)?.[1];
      if (title) heading = title;
      const line = raw.replace(/!\[[^\]]*\]\([^)]*\)|\]\([^)]*\)|[#*`[\]|]/g, '').trim();
      const lower = line.toLowerCase();
      if (line && words.every((w) => lower.includes(w))) found.push({ page, heading, line });
    }
    return found.slice(0, 8);
  });
}
