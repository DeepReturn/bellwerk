import { workloadCsv, workloads, type School, type Teacher } from 'bellwerk';
import { useMemo, useState } from 'react';
import { useI18n } from './i18n';
import { download, fileName, update } from './store';

type Key = 'name' | 'periods' | 'difference' | 'days' | 'gaps' | 'duties' | 'covered' | 'missed';

export function StaffPage({ school }: { school: School }) {
  const { t, m } = useI18n();
  const w = m.words;
  const [sort, setSort] = useState<Key>('name');
  const rows = useMemo(() => workloads(school).map((x) => ({ ...x, teacher: school.teachers.find((y) => y.id === x.teacherId)! })), [school]);
  const sorted = [...rows].sort((a, b) => (sort === 'name' ? a.teacher.name.localeCompare(b.teacher.name) : (b[sort] ?? -Infinity) - (a[sort] ?? -Infinity)));
  const set = (id: string, key: 'target' | 'maxDuties', text: string): void => {
    const n = Number(text);
    if (text && !(n >= 0 && n <= 999)) return;
    update((s) => ({ ...s, teachers: s.teachers.map((x): Teacher => { if (x.id !== id) return x; const { [key]: _, ...rest } = x; return text ? { ...rest, [key]: key === 'maxDuties' ? Math.round(n) : n } : rest; }) }), `${key}${id}`);
  };
  const head = (key: Key, label: string) => <th aria-sort={sort === key ? (key === 'name' ? 'ascending' : 'descending') : undefined}><button className="quiet" onClick={() => setSort(key)}>{label}</button></th>;
  return (
    <div className="narrow-page">
      <div className="row head">
        <h2>{t.staff}</h2><span className="grow" />
        <button disabled={!rows.length} onClick={() => download(`${fileName(school)}-staff.csv`, '\uFEFF' + workloadCsv(school, m), 'text/csv')}>{t.exportCsv}</button>
      </div>
      <p className="muted">{t.staffHint}</p>
      {!rows.length ? <p className="empty">{t.noLessons}</p> : (
        <div className="grid-scroll">
          <table className="figures">
            <thead><tr>{head('name', w.teacher)}{head('periods', w.periodsAWeek)}<th>{w.target}</th>{head('difference', w.difference)}{head('days', w.days)}{head('gaps', w.gaps)}{head('duties', w.duties)}<th>{t.maxDuties}</th>{head('covered', w.covered)}{head('missed', w.missed)}</tr></thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.teacherId}>
                  <th>{r.teacher.name}</th>
                  <td>{r.periods}</td>
                  <td><input type="number" min={0} step="any" aria-label={`${w.target} ${r.teacher.name}`} value={r.target ?? ''} onChange={(e) => set(r.teacherId, 'target', e.target.value)} /></td>
                  <td>{r.difference !== undefined && <span className={`chip ${r.difference ? 'warn' : 'good'}`}>{r.difference > 0 ? '+' : ''}{r.difference}</span>}</td>
                  <td>{r.days}</td><td>{r.gaps}</td><td>{r.duties}</td>
                  <td><input type="number" min={0} aria-label={`${t.maxDuties} ${r.teacher.name}`} value={r.teacher.maxDuties ?? ''} onChange={(e) => set(r.teacherId, 'maxDuties', e.target.value)} /></td>
                  <td>{r.covered}</td><td>{r.missed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
