import { API_BY_NAME, BUILTINS, HAT_BY_NAME } from '@pyrite/compiler';
import type * as Monaco from 'monaco-editor/editor';
import { registerProviders } from './providers';

export const LANGUAGE_ID = 'pyrite';

const KEYWORDS = [
  'and',
  'as',
  'break',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'not',
  'or',
  'pass',
  'return',
  'while',
  // Not supported, but still Python keywords, so they should look like keywords.
  'assert',
  'async',
  'await',
  'class',
  'except',
  'finally',
  'lambda',
  'nonlocal',
  'raise',
  'try',
  'with',
  'yield',
];

// Python with Pyrite's blocks, built-ins and event decorators picked out.
function grammar(): Monaco.languages.IMonarchLanguage {
  return {
    defaultToken: '',
    keywords: KEYWORDS,
    constants: ['True', 'False', 'None'],
    blocks: [...API_BY_NAME.keys()],
    builtins: [...BUILTINS.filter((b) => !b.name.includes('.')).map((b) => b.name), 'math', 'random', 'time'],
    hats: [...HAT_BY_NAME.keys()],
    tokenizer: {
      root: [
        [/#.*$/, 'comment'],
        [/(@)([A-Za-z_]\w*)/, ['hat', { cases: { '@hats': 'hat', '@default': 'decorator' } }]],
        [/\b(def)(\s+)([A-Za-z_]\w*)/, ['keyword', 'white', 'function']],
        [/[fFrRuU]{1,2}"""|"""/, 'string', '@tripleDouble'],
        [/[fFrRuU]{1,2}'''|'''/, 'string', '@tripleSingle'],
        [/[fFrRuU]{1,2}"|"/, 'string', '@double'],
        [/[fFrRuU]{1,2}'|'/, 'string', '@single'],
        [/(\.)([A-Za-z_]\w*)/, ['delimiter', 'identifier']],
        [
          /[A-Za-z_]\w*/,
          {
            cases: {
              '@constants': 'constant',
              '@keywords': 'keyword',
              '@blocks': 'block',
              '@builtins': 'builtin',
              '@default': 'identifier',
            },
          },
        ],
        [/0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+/, 'number'],
        [/(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][+-]?\d+)?/, 'number'],
        [/[()[\]{}]/, '@brackets'],
        [/[-+*/%=<>!:,.]+/, 'delimiter'],
        [/\s+/, 'white'],
      ],
      double: [
        [/[^\\"]+$/, 'string', '@pop'],
        [/[^\\"]+/, 'string'],
        [/\\./, 'string.escape'],
        [/"/, 'string', '@pop'],
      ],
      single: [
        [/[^\\']+$/, 'string', '@pop'],
        [/[^\\']+/, 'string'],
        [/\\./, 'string.escape'],
        [/'/, 'string', '@pop'],
      ],
      tripleDouble: [
        [/[^\\"]+/, 'string'],
        [/\\./, 'string.escape'],
        [/"""/, 'string', '@pop'],
        [/"/, 'string'],
      ],
      tripleSingle: [
        [/[^\\']+/, 'string'],
        [/\\./, 'string.escape'],
        [/'''/, 'string', '@pop'],
        [/'/, 'string'],
      ],
    },
  };
}

function configuration(monaco: typeof Monaco): Monaco.languages.LanguageConfiguration {
  return {
    comments: { lineComment: '#' },
    brackets: [
      ['(', ')'],
      ['[', ']'],
      ['{', '}'],
    ],
    autoClosingPairs: [
      { open: '(', close: ')' },
      { open: '[', close: ']' },
      { open: '{', close: '}' },
      { open: '"', close: '"', notIn: ['string', 'comment'] },
      { open: "'", close: "'", notIn: ['string', 'comment'] },
    ],
    surroundingPairs: [
      { open: '(', close: ')' },
      { open: '[', close: ']' },
      { open: '"', close: '"' },
      { open: "'", close: "'" },
    ],
    wordPattern: /(-?\d*\.\d\w*)|([^`~!@#$%^&*()\-=+[{\]}\\|;:'",.<>/?\s]+)/g,
    onEnterRules: [
      {
        beforeText: /^\s*(?:def|if|elif|else|for|while)\b.*:\s*(#.*)?$/,
        action: { indentAction: monaco.languages.IndentAction.Indent },
      },
      {
        beforeText: /^\s*(?:return\b.*|pass|break|continue)\s*(#.*)?$/,
        action: { indentAction: monaco.languages.IndentAction.Outdent },
      },
    ],
    folding: { offSide: true },
  };
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const hex = (name: string) => css(name).replace('#', '');

// Builds the editor theme from the app's CSS tokens, so the two always match.
function applyTheme(monaco: typeof Monaco): void {
  const dark = document.documentElement.dataset['theme'] !== 'light';
  monaco.editor.defineTheme('pyrite', {
    base: dark ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [
      { token: '', foreground: hex('--color-text') },
      { token: 'comment', foreground: hex('--color-syntax-comment'), fontStyle: 'italic' },
      { token: 'keyword', foreground: hex('--color-syntax-keyword') },
      { token: 'constant', foreground: hex('--color-syntax-constant') },
      { token: 'block', foreground: hex('--color-syntax-block') },
      { token: 'builtin', foreground: hex('--color-syntax-builtin') },
      { token: 'hat', foreground: hex('--color-syntax-hat'), fontStyle: 'bold' },
      { token: 'decorator', foreground: hex('--color-syntax-hat') },
      { token: 'function', foreground: hex('--color-syntax-function') },
      { token: 'string', foreground: hex('--color-syntax-string') },
      { token: 'string.escape', foreground: hex('--color-syntax-keyword') },
      { token: 'number', foreground: hex('--color-syntax-number') },
      { token: 'identifier', foreground: hex('--color-text') },
      { token: 'delimiter', foreground: hex('--color-text-muted') },
    ],
    colors: {
      'editor.background': css('--color-code-bg'),
      'editor.foreground': css('--color-text'),
      'editor.lineHighlightBackground': css('--color-code-line'),
      'editor.lineHighlightBorder': css('--color-code-line'),
      'editor.selectionBackground': css('--color-code-selection'),
      'editorLineNumber.foreground': css('--color-text-faint'),
      'editorLineNumber.activeForeground': css('--color-text-muted'),
      'editorCursor.foreground': css('--color-accent'),
      'editorIndentGuide.background1': css('--color-border'),
      'editorIndentGuide.activeBackground1': css('--color-border-strong'),
      'editorWidget.background': css('--color-bg-raised'),
      'editorWidget.border': css('--color-border-strong'),
      'editorHoverWidget.background': css('--color-bg-raised'),
      'editorHoverWidget.border': css('--color-border-strong'),
      'editorSuggestWidget.background': css('--color-bg-raised'),
      'editorSuggestWidget.border': css('--color-border-strong'),
      'editorSuggestWidget.selectedBackground': css('--color-bg-active'),
      'editorSuggestWidget.highlightForeground': css('--color-accent'),
      'editorError.foreground': css('--color-danger'),
      'editorWarning.foreground': css('--color-warning'),
      'editorInfo.foreground': css('--color-info'),
      focusBorder: css('--color-focus'),
    },
  });
  monaco.editor.setTheme('pyrite');
}

export function registerPyrite(monaco: typeof Monaco): void {
  monaco.languages.register({ id: LANGUAGE_ID, extensions: ['.py'], aliases: ['Pyrite', 'Python'] });
  monaco.languages.setMonarchTokensProvider(LANGUAGE_ID, grammar());
  monaco.languages.setLanguageConfiguration(LANGUAGE_ID, configuration(monaco));
  registerProviders(monaco);
  applyTheme(monaco);
  new MutationObserver(() => applyTheme(monaco)).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
}
