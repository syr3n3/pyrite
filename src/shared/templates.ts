export type ProjectKind = '2d' | '3d';

export interface TemplateInfo {
  id: string;
  name: string;
  description: string;
  kind: ProjectKind;
}

export const TEMPLATES: readonly TemplateInfo[] = [
  {
    id: 'blank-2d',
    name: 'Blank 2D',
    description: 'An empty stage and one sprite that walks with the arrow keys.',
    kind: '2d',
  },
];
