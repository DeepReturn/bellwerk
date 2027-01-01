import { useState } from 'react';

/** A whole number within limits. What is typed stays as it is until the field is left, so it can be emptied and typed again. */
export function NumberInput({ value, min, max, className, onChange }: { value: number; min: number; max: number; className?: string; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string>();
  const fits = (n: number): boolean => Number.isInteger(n) && n >= min && n <= max;
  const leave = (): void => {
    setDraft(undefined);
    if (draft && !fits(Number(draft))) onChange(Math.min(max, Math.max(min, Math.round(Number(draft)))));
  };
  return <input className={className} type="number" min={min} max={max} value={draft ?? value} onBlur={leave} onChange={(e) => { setDraft(e.target.value); if (e.target.value && fits(Number(e.target.value))) onChange(Number(e.target.value)); }} />;
}
