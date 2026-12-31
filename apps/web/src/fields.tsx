import { Triangle } from 'lucide-react';
import { type ChangeEvent, type ReactNode, useId, useState } from 'react';
import { t } from './i18n';
import type { LengthUnit } from './settings';
import { format, mmPer, readAmount } from './text';

interface NumberFieldProps {
  label: string;
  unit?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}

/** Passes on valid values only. An unusable entry is marked and goes back to the last valid value on blur. */
export function NumberField({
  label,
  unit,
  value,
  min,
  max,
  step = 1,
  disabled,
  onChange,
}: NumberFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  // Undo can change the value while the field is in use. What was typed must not hide that.
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    if (draft !== null && Number(draft) !== value) setDraft(null);
  }
  const isValid = (text: string) => text.trim() !== '' && Number(text) >= min && Number(text) <= max;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          title={t('Klik panah, atau tekan tombol ↑ ↓, untuk mengubah {step}', {
            step: `${format(step, 2)} ${unit ?? ''}`.trim(),
          })}
          disabled={disabled}
          value={draft ?? value}
          aria-invalid={draft !== null && !isValid(draft)}
          onChange={(e) => {
            setDraft(e.target.value);
            if (isValid(e.target.value)) onChange(Number(e.target.value));
          }}
          onBlur={() => setDraft(null)}
        />
        {unit && <span className="unit">{unit}</span>}
      </div>
    </div>
  );
}

const round = (n: number) => Math.round(n * 1e4) / 1e4;

/** A length in the user's unit. Values and limits stay in mm, like every length in the app. */
export function LengthField(props: Omit<NumberFieldProps, 'unit' | 'step'> & { unit: LengthUnit }) {
  const { unit, value, min, max, onChange } = props;
  const scale = mmPer(unit);
  return (
    <NumberField
      {...props}
      step={1 / scale}
      value={round(value / scale)}
      min={min / scale}
      max={max / scale}
      onChange={(shown) => onChange(round(shown * scale))}
    />
  );
}

interface MoneyFieldProps {
  label: string;
  value: number;
  step: number;
  onChange: (value: number) => void;
}

/** Sets the thousands apart while it is typed, which a number field of the browser cannot do. */
export function MoneyField({ label, value, step, onChange }: MoneyFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const written = readAmount(format(value, 2));
  // Not when the value was changed in another way.
  const shown = draft !== null && readAmount(draft).value === value ? draft : written.text;
  const stepBy = (by: number) => {
    setDraft(null);
    onChange(readAmount(format(Math.max(0, value + by), 2)).value);
  };
  function onType(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const { text, value } = readAmount(input.value);
    // The cursor stays between the same digits.
    const count = (part: string) => part.replace(/\D/g, '').length;
    const after = count(input.value.slice(input.selectionStart ?? input.value.length));
    let at = text.length;
    while (at > 0 && count(text.slice(at)) < after) at--;
    // Deleting forward goes on past the sign between the thousands.
    if ((e.nativeEvent as InputEvent).inputType === 'deleteContentForward')
      while (at < text.length && count(text.slice(at + 1)) === after) at++;
    input.value = text;
    input.setSelectionRange(at, at);
    setDraft(text);
    onChange(value);
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          className="money"
          title={t('Klik panah, atau tekan tombol ↑ ↓, untuk mengubah {step}', {
            step: t('Rp {n}', { n: format(step) }),
          })}
          value={shown}
          onChange={onType}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
            e.preventDefault();
            stepBy(e.key === 'ArrowUp' ? step : -step);
          }}
          onBlur={() => setDraft(null)}
        />
        <span className="unit">{t('Rp')}</span>
        {/* The keyboard has the arrow keys for this. */}
        <span className="arrows" aria-hidden="true">
          <button type="button" tabIndex={-1} onClick={() => stepBy(step)}>
            <Triangle size={6} fill="currentColor" />
          </button>
          <button type="button" tabIndex={-1} onClick={() => stepBy(-step)}>
            <Triangle size={6} fill="currentColor" transform="rotate(180)" />
          </button>
        </span>
      </div>
    </div>
  );
}

interface SelectFieldProps<T extends string | number> {
  label: string;
  value: T;
  /** Options with a group are listed below its name. */
  options: readonly (readonly [value: T, text: string, group?: string])[];
  onChange: (value: T) => void;
}

export function SelectField<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: SelectFieldProps<T>) {
  const id = useId();
  const optionsIn = (group?: string) =>
    options
      .filter(([, , g]) => g === group)
      .map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ));
  const groups = [...new Set(options.flatMap(([, , group]) => group ?? []))];
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(options.find(([v]) => String(v) === e.target.value)![0])}
      >
        {optionsIn()}
        {groups.map((group) => (
          <optgroup key={group} label={group}>
            {optionsIn(group)}
          </optgroup>
        ))}
      </select>
    </div>
  );
}

interface RangeFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

/** For what is judged by eye, so the number itself does not matter. */
export function RangeField({ label, onChange, ...range }: RangeFieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        step={(range.max - range.min) / 100}
        {...range}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

interface CheckFieldProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}

export function CheckField({ checked, onChange, children }: CheckFieldProps) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}
