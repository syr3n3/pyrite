import * as Blockly from 'blockly/core';
import { isNumeric } from '@pyrite/compiler';

// Supplies what a dropdown offers: the project's sprites, costumes, messages and so on.
type ChoiceSource = (kind: string) => readonly string[];

let source: ChoiceSource = () => [];

export function setChoiceSource(next: ChoiceSource): void {
  source = next;
}

// Asks for a new name. Set by the editor, which shows a dialog.
type NameRequest = (kind: string, done: (name: string) => void) => void;

let requestName: NameRequest = () => undefined;

export function setNameRequest(next: NameRequest): void {
  requestName = next;
}

// Kinds you can add to from the dropdown itself.
const NEW_LABELS: Record<string, string> = { message: 'New message...', variable: 'New variable...' };
// Can't be typed into a name, so it never clashes with a real value.
const NEW = '\u0000new';

// A dropdown whose options come from the project. It accepts any text, because the Python
// may name something that doesn't exist yet; the Problems panel is what reports that.
export class FieldChoice extends Blockly.FieldDropdown {
  constructor(
    value: string,
    private readonly kind: string,
    private readonly specials: readonly string[] = [],
  ) {
    super(function (this: Blockly.FieldDropdown) {
      return (this as FieldChoice).choices();
    });
    this.setValue(value);
  }

  static override fromJson(options: Blockly.FieldConfig): FieldChoice {
    const { value, kind, specials } = options as { value: string; kind: string; specials?: string[] };
    return new FieldChoice(value, kind, specials);
  }

  private choices(): Blockly.MenuOption[] {
    // The base constructor asks for options before `kind` is set.
    if (!this.kind) return [['', '']];
    const names = new Set([...this.specials, ...source(this.kind)]);
    const value = this.getValue();
    if (value) names.add(value);
    const options: Blockly.MenuOption[] = [...names].map((n) => [n, n]);
    const add = NEW_LABELS[this.kind];
    if (add) options.push([add, NEW]);
    return options.length ? options : [['', '']];
  }

  protected override doClassValidation_(value?: unknown): string | null {
    return typeof value === 'string' ? value : null;
  }

  protected override getText_(): string {
    return this.getValue() ?? '';
  }

  protected override onItemSelected_(menu: Blockly.Menu, item: Blockly.MenuItem): void {
    if (item.getValue() === NEW) requestName(this.kind, (name) => this.setValue(name));
    else super.onItemSelected_(menu, item);
  }
}

// A number as Python writes it. Keeps 0xff0000 and 1_000 as typed.
export class FieldNumberText extends Blockly.FieldTextInput {
  static override fromJson(options: Blockly.FieldConfig): FieldNumberText {
    return new FieldNumberText((options as { text: string }).text);
  }

  protected override doClassValidation_(value?: unknown): string | null {
    const text = String(value ?? '').trim();
    return isNumeric(text) ? text : null;
  }
}

export function registerFields(): void {
  Blockly.fieldRegistry.register('field_choice', FieldChoice);
  Blockly.fieldRegistry.register('field_number_text', FieldNumberText);
}
