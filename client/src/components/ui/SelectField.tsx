import { useId } from 'react';

export function SelectField({
  label,
  name,
  value,
  options,
  error,
  placeholder = 'Select…',
  onChange,
}: {
  label: string;
  name: string;
  value: string;
  /** Plain values, or value/label pairs. */
  options: readonly (string | { value: string; label: string })[];
  /** Text of the empty first option; omit for none. */
  placeholder?: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <select
        id={id}
        name={name}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`mt-1 block w-full rounded-md border bg-white px-3 py-2 text-sm ${
          error ? 'border-red-400' : 'border-slate-300'
        }`}
      >
        {placeholder !== '' && <option value="">{placeholder}</option>}
        {options.map((option) => {
          const { value: v, label: l } =
            typeof option === 'string' ? { value: option, label: option } : option;
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </select>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
