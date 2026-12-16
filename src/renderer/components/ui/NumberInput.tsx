import { useState, type InputHTMLAttributes } from 'react';
import { TextInput } from './Field';

interface NumberInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max'> {
  value: number;
  // Called with every valid value as it's typed.
  onChange?: (value: number) => void;
  // Called once, on Enter or when the field is left, if the value changed.
  onCommit?: (value: number) => void;
  min?: number;
  max?: number;
}

// Up to two decimals, without trailing zeros.
const show = (n: number) => String(Math.round(n * 100) / 100);

// A number field that applies every valid value as it's typed. While focused it keeps the
// typed text, so "-" or "1." on the way to a number isn't rewritten. Up and Down step by 1,
// or by 10 with Shift.
export function NumberInput({ value, onChange, onCommit, min = -Infinity, max = Infinity, ...rest }: NumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <TextInput
      inputMode="decimal"
      {...rest}
      className={`tabular ${rest.className ?? ''}`}
      value={draft ?? show(value)}
      onFocus={(e) => {
        setDraft(show(value));
        e.target.select();
      }}
      onBlur={() => {
        const n = Number(draft);
        if (draft?.trim() && Number.isFinite(n) && clamp(n) !== value) onCommit?.(clamp(n));
        setDraft(null);
      }}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value.trim() !== '' && Number.isFinite(n)) onChange?.(clamp(n));
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        const next = clamp(
          (onChange ? value : Number(draft) || value) + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1),
        );
        onChange?.(next);
        setDraft(show(next));
      }}
    />
  );
}
