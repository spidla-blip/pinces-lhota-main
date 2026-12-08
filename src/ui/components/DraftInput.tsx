import { useEffect, useState, type InputHTMLAttributes } from 'react';

/**
 * Input s lokálním konceptem: ukládá při opuštění pole nebo Enteru,
 * takže živá data z DB nepřeskakují kurzor.
 */
export function DraftInput(
  props: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
    value: string;
    onCommit: (v: string) => void;
    validate?: (v: string) => boolean;
  },
) {
  const { value, onCommit, validate, className, ...rest } = props;
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const invalid = validate ? !validate(draft) : false;
  const commit = () => {
    if (draft === value) return;
    if (invalid) {
      setDraft(value);
      return;
    }
    onCommit(draft);
  };
  return (
    <input
      {...rest}
      className={`${className ?? 'field'} ${invalid ? 'invalid' : ''}`}
      aria-invalid={invalid || undefined}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') setDraft(value);
      }}
    />
  );
}
