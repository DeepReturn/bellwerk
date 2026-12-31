import { describeRule, getRule, lessonLabel, listRules, resolveParams, ruleTitle, type ParamSpec, type PlanCheck, type RuleInstance, type RuleTarget, type School, type Slot } from 'bellwerk';
import { useState } from 'react';
import { Picks } from './DataPage';
import { useI18n } from './i18n';
import { newId, update } from './store';
import { WeekGrid } from './WeekGrid';

export function RulesPage({ school, check }: { school: School; check: PlanCheck }) {
  const { t, m, f } = useI18n();
  const [openId, setOpenId] = useState<string>();
  const patch = (id: string, change: Partial<RuleInstance>, tag?: string): void => update((s) => ({ ...s, rules: s.rules.map((r) => (r.id === id ? { ...r, ...change } : r)) }), tag);
  const groups = [['class', t.classes], ['teacher', t.teachers], ['lesson', t.lessons], ['lessons', t.lessons]] as const;
  const broken = new Map<string, number>();
  for (const b of check.broken) broken.set(b.ruleId, (broken.get(b.ruleId) ?? 0) + 1);
  const add = (type: string): void => {
    const def = getRule(type)!;
    const id = newId('rule');
    // Rules about "these lessons" are meaningless without a choice, so they start with none.
    update((s) => ({ ...s, rules: [...s.rules, { id, type, ...(def.required ? { required: true } : { weight: 5 }), ...(def.scope === 'lessons' ? { on: { lessonIds: [] } } : {}) }] }));
    setOpenId(id);
  };
  const audience = (r: RuleInstance): string => {
    const on = r.on;
    if (!on) return t.everyone;
    const names = [
      ...(on.classIds ?? []).map((id) => school.classes.find((c) => c.id === id)?.name ?? id),
      ...(on.teacherIds ?? []).map((id) => school.teachers.find((c) => c.id === id)?.name ?? id),
      ...(on.subjectIds ?? []).map((id) => school.subjects.find((c) => c.id === id)?.name ?? id),
      ...(on.lessonIds ?? []).map((id) => lessonLabel(school, id)),
    ];
    return names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '') : '–';
  };
  return (
    <div className="narrow-page">
      <div className="row head">
        <h2>{t.rules}</h2><span className="grow" />
        <select aria-label={t.addRule} value="" onChange={(e) => e.target.value && add(e.target.value)}>
          <option value="">{t.addRule}</option>
          {groups.map(([scope, label]) => (
            <optgroup key={scope} label={label}>{listRules().filter((r) => r.scope === scope).map((r) => <option key={r.type} value={r.type}>{ruleTitle(r.type, m)}</option>)}</optgroup>
          ))}
        </select>
      </div>
      <ul className="rows">
        {school.rules.map((r) => {
          const def = getRule(r.type);
          const open = r.id === openId;
          return (
            <li key={r.id} className={`${open ? 'open' : ''}${r.disabled ? ' off' : ''}`}>
              <div className="line">
                <input type="checkbox" aria-label={ruleTitle(r.type, m)} checked={!r.disabled} onChange={(e) => patch(r.id, { disabled: !e.target.checked })} />
                <div className="rule-text"><b>{ruleTitle(r.type, m)}</b><span>{describeRule(school, r, m)}</span><small className="muted">{audience(r)}</small></div>
                {!r.disabled && school.plan.length > 0 && <span className={`chip ${broken.has(r.id) ? (r.required ? 'bad' : 'warn') : 'good'}`}>{broken.has(r.id) ? f(t.ruleBroken, { n: broken.get(r.id) }) : t.kept}</span>}
                <span className={r.required ? 'level required' : 'level'}>{r.required ? t.required : `${t.wish} ${r.weight ?? 5}`}</span>
                {def && <button aria-expanded={open} onClick={() => setOpenId(open ? undefined : r.id)}>{open ? t.done : t.edit}</button>}
                <button className="quiet" aria-label={`${t.remove} ${ruleTitle(r.type, m)}`} title={t.remove} onClick={() => update((s) => ({ ...s, rules: s.rules.filter((x) => x.id !== r.id) }))}>×</button>
              </div>
              {open && def && <RuleForm school={school} rule={r} patch={(c, tag) => patch(r.id, c, tag)} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const LABELS: Record<string, Record<string, string>> = {
  en: { max: 'At most', min: 'At least', from: 'From period', to: 'To period', length: 'Free periods', days: 'Days apart', period: 'Period', lateDays: 'Days it may be later', slots: 'Times' },
  de: { max: 'Höchstens', min: 'Mindestens', from: 'Ab Lektion', to: 'Bis Lektion', length: 'Freie Lektionen', days: 'Tage Abstand', period: 'Lektion', lateDays: 'Tage mit Ausnahme', slots: 'Zeiten' },
};

function RuleForm({ school, rule, patch }: { school: School; rule: RuleInstance; patch: (c: Partial<RuleInstance>, tag?: string) => void }) {
  const { t, language } = useI18n();
  const def = getRule(rule.type)!;
  const values = resolveParams(def, rule.params, school);
  const set = (key: string, value: unknown): void => patch({ params: { ...rule.params, [key]: value } }, `${rule.id}${key}`);
  const label = (key: string): string => LABELS[language]?.[key] ?? LABELS.en![key] ?? key;
  const targets: [keyof RuleTarget, string, { id: string; name: string }[]][] =
    def.scope === 'teacher' ? [['teacherIds', t.teachers, school.teachers]]
    : def.scope === 'class' ? [['classIds', t.classes, school.classes]]
    : def.scope === 'lesson' ? [['subjectIds', t.subjects, school.subjects], ['classIds', t.classes, school.classes]]
    : [['lessonIds', t.lessons, school.lessons.map((l) => ({ id: l.id, name: lessonLabel(school, l.id) }))]];
  return (
    <div className="more">
      <div className="fields">
        <label className="check"><input type="checkbox" checked={!!rule.required} onChange={(e) => patch({ required: e.target.checked })} />{t.required}</label>
        {!rule.required && <label>{t.weight}<input type="range" min={1} max={10} value={rule.weight ?? 5} onChange={(e) => patch({ weight: Number(e.target.value) }, `w${rule.id}`)} /></label>}
        {Object.entries(def.params as Record<string, ParamSpec>).map(([key, spec]) =>
          spec.kind === 'number' ? <label key={key}>{label(key)}<input type="number" min={spec.min} max={spec.max} value={values[key] as number} onChange={(e) => e.target.value !== '' && set(key, Math.min(spec.max, Math.max(spec.min, Math.round(Number(e.target.value)))))} /></label>
          : spec.kind === 'period' ? <label key={key}>{label(key)}<select value={values[key] as number} onChange={(e) => set(key, Number(e.target.value))}>{school.periods.map((p, i) => <option key={i} value={i}>{p.name}</option>)}</select></label>
          : <div key={key}><h3>{label(key)}</h3><WeekGrid school={school} label={label(key)} positive={rule.type === 'lesson.onlyAt'} value={values[key] as Slot[]} onChange={(s) => set(key, s)} /></div>,
        )}
      </div>
      {targets.map(([key, title, options]) => {
        const ids = rule.on?.[key] as string[] | undefined;
        return (
          <div key={key}>
            <h3>{t.forWhom}: {title}</h3>
            {def.scope !== 'lessons' && (
              <label className="check"><input type="checkbox" checked={!ids} onChange={(e) => {
                const { [key]: _, ...rest } = rule.on ?? {};
                patch({ on: e.target.checked ? (Object.keys(rest).length ? rest : undefined) : { ...rest, [key]: [] } });
              }} />{t.everyone}</label>
            )}
            {ids && <Picks options={options} value={ids} onChange={(list) => patch({ on: { ...rule.on, [key]: list } })} />}
          </div>
        );
      })}
    </div>
  );
}
