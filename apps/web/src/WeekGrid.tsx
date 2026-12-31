import type { School, Slot } from 'bellwerk';
import { useRef } from 'react';
import { useI18n } from './i18n';

interface Props {
  school: School;
  /** Marked slots. */
  value: Slot[];
  onChange: (slots: Slot[]) => void;
  label: string;
  /** Marked means "allowed" instead of "blocked". */
  positive?: boolean;
}

/** A small week where times can be marked by clicking or dragging. */
export function WeekGrid({ school, value, onChange, label, positive }: Props) {
  const { t } = useI18n();
  const paint = useRef<boolean | undefined>(undefined);
  const has = (d: number, p: number): boolean => value.some((s) => s[0] === d && s[1] === p);
  const set = (d: number, p: number, on: boolean): void => {
    if (has(d, p) === on) return;
    onChange(on ? [...value, [d, p]] : value.filter((s) => s[0] !== d || s[1] !== p));
  };
  return (
    <table className={`week${positive ? ' positive' : ''}`} aria-label={label} onPointerUp={() => (paint.current = undefined)} onPointerLeave={() => (paint.current = undefined)}>
      <thead>
        <tr><th />{school.days.map((d, i) => <th key={i}>{d.name.slice(0, 2)}</th>)}</tr>
      </thead>
      <tbody>
        {school.periods.map((p, pi) => (
          <tr key={pi}>
            <th>{p.name}</th>
            {school.days.map((d, di) => (
              <td key={di}>
                <button
                  aria-pressed={has(di, pi)}
                  aria-label={`${d.name} ${p.name}, ${has(di, pi) !== !!positive ? t.blocked : t.free}`}
                  onPointerDown={(e) => { e.currentTarget.releasePointerCapture(e.pointerId); paint.current = !has(di, pi); set(di, pi, paint.current); }}
                  onPointerEnter={() => paint.current !== undefined && set(di, pi, paint.current)}
                  onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); set(di, pi, !has(di, pi)); } }}
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
