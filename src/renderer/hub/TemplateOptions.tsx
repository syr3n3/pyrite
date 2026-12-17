import type { OptionValue, TemplateInfo, TemplateOption } from '@shared/templates';
import { Segmented } from '../components/ui/Segmented';
import styles from './NewProject.module.css';

interface TemplateOptionsProps {
  template: TemplateInfo;
  choices: Record<string, OptionValue>;
  onChange: (id: string, value: OptionValue) => void;
}

// Every option as a row of buttons, so each choice is one click and all of them show at once.
function choicesOf(option: TemplateOption): { value: string; label: string }[] {
  if (option.type === 'toggle')
    return [
      { value: 'true', label: 'On' },
      { value: 'false', label: 'Off' },
    ];
  if (option.type === 'number')
    return Array.from({ length: option.max - option.min + 1 }, (_, i) => {
      const n = String(option.min + i);
      return { value: n, label: n };
    });
  return option.choices;
}

const fromButton = (option: TemplateOption, value: string): OptionValue =>
  option.type === 'toggle' ? value === 'true' : option.type === 'number' ? Number(value) : value;

export function TemplateOptions({ template, choices, onChange }: TemplateOptionsProps) {
  return (
    <div className={styles['options']}>
      {(template.options ?? []).map((option) => (
        <div key={option.id} className={styles['option']}>
          <span className={styles['optionLabel']} aria-hidden>
            {option.label}
          </span>
          <Segmented
            label={option.label}
            value={String(choices[option.id] ?? option.default)}
            options={choicesOf(option)}
            onChange={(value) => onChange(option.id, fromButton(option, value))}
          />
        </div>
      ))}
      <p className={styles['optionsHint']}>
        These go in <code>scripts/settings.py</code>, where they can be changed at any time.
      </p>
    </div>
  );
}
