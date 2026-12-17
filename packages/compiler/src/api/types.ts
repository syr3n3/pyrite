import type { ChoiceName } from './menus';

export type Category =
  | 'motion'
  | 'looks'
  | 'sound'
  | 'events'
  | 'control'
  | 'sensing'
  | 'operators'
  | 'variables'
  | 'pen'
  | 'animation'
  | 'python';

// The shadow type Scratch draws in an empty input. The numbers are Scratch's own
// primitive codes from project.json, e.g. [4, "10"] is a number input holding 10.
export type Slot = 'number' | 'positive' | 'whole' | 'integer' | 'angle' | 'color' | 'text';

export const SLOT_CODES: Record<Slot, number> = {
  number: 4,
  positive: 5,
  whole: 6,
  integer: 7,
  angle: 8,
  color: 9,
  text: 10,
};

export type MenuValues = 'target' | 'key' | 'costume' | 'backdrop' | 'sound' | 'penParam' | 'sprite';

export interface MenuSpec {
  opcode: string;
  field: string;
  values: MenuValues;
  // Which special targets ("mouse-pointer", "edge"...) this menu offers.
  specials?: readonly string[];
  default: string;
}

export type ParamType =
  | { kind: 'value'; slot: Slot }
  | { kind: 'boolean' }
  | { kind: 'menu'; menu: MenuSpec }
  | { kind: 'field'; choice: ChoiceName }
  | { kind: 'broadcast' }
  | { kind: 'property' };

export interface ApiParam {
  // The Python parameter name shown in signatures and completions.
  name: string;
  // The Scratch input or field name in project.json.
  input: string;
  type: ParamType;
  // Default shown in the blocks toolbox and in snippets.
  default: string;
}

export type BlockShape = 'stack' | 'cap' | 'reporter' | 'boolean' | 'hat';

export interface ApiEntry {
  name: string;
  category: Category;
  shape: BlockShape;
  opcode: string;
  params: readonly ApiParam[];
  // Fields fixed by this entry, e.g. costume_name sets NUMBER_NAME to "name".
  fixedFields?: Readonly<Record<string, string>>;
  // The block as it reads in Scratch, with [brackets] for inputs.
  label: string;
  doc: string;
  example: string;
  only?: 'sprite' | 'stage';
  extension?: 'pen';
}

// Python built-ins and module functions that Pyrite lowers by hand rather than
// mapping to one block. Listed so completions, hover and docs cover them too.
export interface BuiltinDoc {
  name: string;
  signature: string;
  category: Category;
  shape: 'stack' | 'reporter' | 'boolean';
  doc: string;
  example: string;
}
