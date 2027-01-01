import { audienceLabel, formatBlocks, parseBlocks, type Audience, type Lesson, type Room, type School, type SchoolClass, type Subject, type Teacher } from 'bellwerk';
import { useMemo, useState } from 'react';
import { lessonsUsing, removeItem, removeTime, tidy, type ListKey } from './edit';
import { useI18n } from './i18n';
import { newId, update } from './store';
import { WeekGrid } from './WeekGrid';

type Section = 'lessons' | 'classes' | 'teachers' | 'subjects' | 'rooms' | 'times';
const SECTIONS: Section[] = ['lessons', 'classes', 'teachers', 'subjects', 'rooms', 'times'];
const PALETTE = ['#2f6fb0', '#c0503c', '#7a4fa3', '#3b8a4e', '#c77d1e', '#2a8c8c', '#b0568c', '#8a6d3b', '#45567a', '#5f8f2a'];

export function DataPage({ school }: { school: School }) {
  const { t } = useI18n();
  const [section, setSection] = useState<Section>('lessons');
  const count = { lessons: school.lessons.length, classes: school.classes.length, teachers: school.teachers.length, subjects: school.subjects.length, rooms: school.rooms.length, times: undefined };
  return (
    <div className="split two">
      <aside className="side">
        <label>{t.schoolName}
          <input value={school.name} onChange={(e) => update((s) => ({ ...s, name: e.target.value }), 'name')} />
        </label>
        <ul className="list">
          {SECTIONS.map((x) => (
            <li key={x}><button aria-current={section === x ? 'true' : undefined} onClick={() => setSection(x)}><span>{t[x]}</span>{count[x] !== undefined && <em className="count">{count[x]}</em>}</button></li>
          ))}
        </ul>
      </aside>
      <section className="plan">
        {section === 'lessons' && <Lessons school={school} />}
        {section === 'times' && <Times school={school} />}
        {section !== 'lessons' && section !== 'times' && <Items key={section} school={school} kind={section} />}
      </section>
    </div>
  );
}

type Item = Subject & Teacher & SchoolClass & Room;

function Items({ school, kind }: { school: School; kind: ListKey }) {
  const { t, f } = useI18n();
  const [openId, setOpenId] = useState<string>();
  const [search, setSearch] = useState('');
  const list = school[kind] as Item[];
  const patch = (id: string, change: Partial<Item>, tag?: string): void =>
    update((s) => ({ ...s, [kind]: (s[kind] as Item[]).map((x) => { if (x.id !== id) return x; const next = { ...x, ...change }; for (const k of Object.keys(change) as (keyof Item)[]) if (change[k] === undefined) delete next[k]; return next; }) }), tag);
  const add = (): void => {
    const id = newId(kind.slice(0, 1));
    update((s) => ({ ...s, [kind]: [...s[kind], { id, name: '', ...(kind === 'subjects' ? { color: PALETTE[s.subjects.length % PALETTE.length]! } : {}) }] }));
    setSearch('');
    setOpenId(id);
  };
  const load = useMemo(() => {
    const n = new Map<string, number>();
    for (const l of school.lessons) {
      const total = l.blocks.reduce((a, b) => a + b, 0) * (l.week ? 0.5 : 1);
      const ids = kind === 'teachers' ? l.teacherIds : kind === 'subjects' ? [l.subjectId] : kind === 'classes' ? [...new Set(l.audience.filter((a) => !a.groupId).map((a) => a.classId))] : [];
      for (const id of ids) n.set(id, (n.get(id) ?? 0) + total);
    }
    return n;
  }, [school.lessons, kind]);
  const remove = (x: Item): void => {
    const used = lessonsUsing(school, kind, x.id).length;
    if (used && !window.confirm(f(t.removeAsk, { name: x.name, n: used }))) return;
    update((s) => removeItem(s, kind, x.id));
  };
  // A row that is being edited stays, even when its new name no longer fits the search.
  const [editing, setEditing] = useState<string>();
  const shown = list.filter((x) => x.id === openId || x.id === editing || `${x.name} ${x.short ?? ''}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <div className="row head"><h2>{t[kind]}</h2><span className="grow" /><input type="search" placeholder={t.search} aria-label={t.search} value={search} onChange={(e) => setSearch(e.target.value)} /><button className="primary" onClick={add}>{t.add}</button></div>
      <ul className="rows">
        {shown.map((x) => (
          <li key={x.id} className={x.id === openId ? 'open' : ''} onFocus={() => setEditing(x.id)} onBlur={() => setEditing(undefined)}>
            <div className="line">
              {kind === 'subjects' && <input type="color" aria-label={t.color} value={/^#[0-9a-f]{6}$/i.test(x.color ?? '') ? x.color : '#7b8794'} onChange={(e) => patch(x.id, { color: e.target.value }, `color${x.id}`)} />}
              <input className="wide" aria-label={t.name} placeholder={t.name} autoFocus={x.id === openId && !x.name} value={x.name} onChange={(e) => patch(x.id, { name: e.target.value }, `name${x.id}`)} />
              <input className="narrow" aria-label={t.short} placeholder={t.short} value={x.short ?? ''} onChange={(e) => patch(x.id, { short: e.target.value || undefined }, `short${x.id}`)} />
              {kind === 'classes' && <NumberField label={t.size} value={x.size} onChange={(size) => patch(x.id, { size }, `size${x.id}`)} />}
              {kind === 'rooms' && <NumberField label={t.capacity} value={x.capacity} onChange={(capacity) => patch(x.id, { capacity }, `cap${x.id}`)} />}
              <span className="muted grow">{load.has(x.id) ? f(t.periodsTotal, { n: load.get(x.id) }) : ''}</span>
              {kind !== 'subjects' && <button aria-expanded={x.id === openId} onClick={() => setOpenId(x.id === openId ? undefined : x.id)}>{x.id === openId ? t.done : t.details}</button>}
              <button className="quiet" aria-label={`${t.remove} ${x.name}`} title={t.remove} onClick={() => remove(x)}>×</button>
            </div>
            {x.id === openId && kind !== 'subjects' && (
              <div className="more">
                <div>
                  <h3>{t.availability}</h3>
                  <WeekGrid school={school} label={`${t.availability} ${x.name}`} value={x.blocked ?? []} onChange={(blocked) => patch(x.id, { blocked: blocked.length ? blocked : undefined }, `blocked${x.id}`)} />
                  <p className="muted">{t.availabilityHint}</p>
                  {(kind === 'classes' || kind === 'teachers') && list.length > 1 && !!x.blocked && (
                    list.every((y) => x.blocked!.every((b) => y.blocked?.some((c) => c.join() === b.join())))
                      ? <p role="status">✓ {kind === 'classes' ? t.sharedClasses : t.sharedTeachers}</p>
                      : <button onClick={() => update((s) => ({ ...s, [kind]: (s[kind] as Item[]).map((y) => (x.blocked ? { ...y, blocked: [...new Map([...(y.blocked ?? []), ...x.blocked].map((b) => [b.join(), b])).values()] } : y)) }))}>{kind === 'classes' ? t.allClasses : t.allTeachers}</button>
                  )}
                </div>
                {kind === 'teachers' && (
                  <div><h3>{t.teaches}</h3><Picks options={school.subjects} value={x.subjectIds ?? []} onChange={(subjectIds) => patch(x.id, { subjectIds })} /></div>
                )}
                {kind === 'classes' && <Groups school={school} item={x} patch={(c) => patch(x.id, c, `groups${x.id}`)} />}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number | undefined; onChange: (n: number | undefined) => void }) {
  return <input className="narrow" type="number" min={0} max={9999} aria-label={label} placeholder={label} title={label} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Math.max(0, Math.round(Number(e.target.value))))} />;
}

export function Picks({ options, value, onChange }: { options: { id: string; name: string }[]; value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const shown = options.filter((o) => value.includes(o.id) || o.name.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="picks">
      {options.length > 14 && <input type="search" placeholder={t.search} aria-label={t.search} value={search} onChange={(e) => setSearch(e.target.value)} />}
      <div className="pick-list">
        {shown.map((o) => (
          <label key={o.id} className={value.includes(o.id) ? 'on' : ''}>
            <input type="checkbox" checked={value.includes(o.id)} onChange={(e) => onChange(e.target.checked ? [...value, o.id] : value.filter((x) => x !== o.id))} />{o.name}
          </label>
        ))}
      </div>
    </div>
  );
}

function Groups({ school, item, patch }: { school: School; item: Item; patch: (c: Partial<Item>) => void }) {
  const { t, f } = useI18n();
  const groups = item.groups ?? [];
  const removeGroup = (id: string, name: string): void => {
    const uses = school.lessons.filter((l) => l.audience.some((a) => a.classId === item.id && a.groupId === id));
    if (uses.length && !window.confirm(f(t.removeAsk, { name, n: uses.length }))) return;
    update((s) => tidy({
      ...s,
      classes: s.classes.map((c) => (c.id === item.id ? { ...c, groups: c.groups!.filter((g) => g.id !== id) } : c)),
      // A lesson only for this group goes, shared lessons stay for the others.
      lessons: s.lessons.flatMap((l) => { const audience = l.audience.filter((a) => a.classId !== item.id || a.groupId !== id); return l.audience.length && !audience.length ? [] : [{ ...l, audience }]; }),
    }));
  };
  return (
    <div>
      <h3>{t.homeRoom}</h3>
      <select aria-label={t.homeRoom} value={item.homeRoomId ?? ''} onChange={(e) => patch({ homeRoomId: e.target.value || undefined })}>
        <option value="">{t.none}</option>
        {school.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
      </select>
      <h3>{t.groups}</h3>
      {groups.map((g) => (
        <div key={g.id} className="line">
          <input aria-label={t.name} placeholder={t.name} value={g.name} onChange={(e) => patch({ groups: groups.map((x) => (x.id === g.id ? { ...x, name: e.target.value } : x)) })} />
          {!g.cohorts && <input aria-label={t.division} placeholder={t.division} value={g.division ?? ''} onChange={(e) => patch({ groups: groups.map((x) => { if (x.id !== g.id) return x; const { division: _, ...rest } = x; return e.target.value ? { ...rest, division: e.target.value } : rest; }) })} />}
          <button className="quiet" aria-label={`${t.remove} ${g.name}`} onClick={() => removeGroup(g.id, g.name)}>×</button>
        </div>
      ))}
      <button onClick={() => patch({ groups: [...groups, { id: newId('g'), name: '', division: groups[groups.length - 1]?.division ?? '1' }] })}>{t.add}</button>
      <p className="muted">{t.groupHint}</p>
    </div>
  );
}

function Lessons({ school }: { school: School }) {
  const { t, f } = useI18n();
  const [search, setSearch] = useState('');
  const [classId, setClassId] = useState('');
  const [openId, setOpenId] = useState<string>();
  const [limit, setLimit] = useState(100);
  const name = (list: { id: string; name: string }[], id: string): string => list.find((x) => x.id === id)?.name ?? '';
  const texts = useMemo(
    () => new Map(school.lessons.map((l) => [l.id, [name(school.subjects, l.subjectId), l.audience.map((a) => audienceLabel(school, a)).join(', '), l.teacherIds.map((x) => name(school.teachers, x)).join(', ')]])),
    [school],
  );
  const patch = (id: string, change: (l: Lesson) => Lesson, tag?: string): void =>
    update((s) => tidy({ ...s, lessons: s.lessons.map((l) => (l.id === id ? change(l) : l)) }), tag);
  const add = (): void => {
    const id = newId('l');
    update((s) => ({ ...s, lessons: [{ id, subjectId: s.subjects[0]!.id, teacherIds: [], audience: classId ? [{ classId }] : [], blocks: [1, 1] }, ...s.lessons] }));
    setSearch('');
    setOpenId(id);
  };
  const shown = school.lessons.filter((l) => l.id === openId || ((!classId || l.audience.some((a) => a.classId === classId)) && texts.get(l.id)!.join(' ').toLowerCase().includes(search.toLowerCase())));

  return (
    <>
      <div className="row head">
        <h2>{t.lessons}</h2><span className="grow" />
        <select aria-label={t.class} value={classId} onChange={(e) => setClassId(e.target.value)}><option value="">{t.classes}: {t.everyone}</option>{school.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <input type="search" placeholder={t.search} aria-label={t.search} value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="primary" disabled={!school.subjects.length} onClick={add}>{t.add}</button>
      </div>
      {!school.subjects.length && <p className="empty">{t.noLessons}</p>}
      <ul className="rows">
        {shown.slice(0, limit).map((l) => {
          const [subject, who, teachers] = texts.get(l.id)!;
          return (
            <li key={l.id} className={l.id === openId ? 'open' : ''}>
              <div className="line">
                <span className="dot" style={{ background: school.subjects.find((s) => s.id === l.subjectId)?.color ?? '#7b8794' }} />
                <b className="cell-subject">{subject}</b><span className="cell-who">{who || '–'}</span><span className="cell-teacher">{teachers || '–'}</span>
                <span className="muted grow">{formatBlocks(l.blocks)}{l.week ? ` · ${t.week} ${l.week}` : ''}</span>
                <button aria-expanded={l.id === openId} onClick={() => setOpenId(l.id === openId ? undefined : l.id)}>{l.id === openId ? t.done : t.edit}</button>
                <button className="quiet" aria-label={`${t.remove} ${subject} ${who}`} title={t.remove} onClick={() => update((s) => tidy({ ...s, lessons: s.lessons.filter((x) => x.id !== l.id) }))}>×</button>
              </div>
              {l.id === openId && <LessonForm school={school} lesson={l} patch={(c, tag) => patch(l.id, c, tag)} />}
            </li>
          );
        })}
      </ul>
      {shown.length > limit && <button onClick={() => setLimit(limit + 200)}>{f('+ {n}', { n: shown.length - limit })}</button>}
    </>
  );
}

function LessonForm({ school, lesson, patch }: { school: School; lesson: Lesson; patch: (c: (l: Lesson) => Lesson, tag?: string) => void }) {
  const { t } = useI18n();
  // Saved when the field is left: half a number would already take lessons out of the plan.
  const [blocks, setBlocks] = useState<string>();
  const parsed = parseBlocks(blocks ?? formatBlocks(lesson.blocks));
  const valid = parsed && parsed.every((b) => b <= school.periods.length);
  const saveBlocks = (): void => {
    if (!valid) return;
    setBlocks(undefined);
    if (parsed.join() !== lesson.blocks.join()) patch((l) => ({ ...l, blocks: parsed }));
  };
  const audience = school.classes.flatMap((c) => [{ id: c.id, name: c.name }, ...(c.groups ?? []).map((g) => ({ id: `${c.id}/${g.id}`, name: `${c.name} / ${g.name}` }))]);
  const toKey = (a: Audience): string => (a.groupId ? `${a.classId}/${a.groupId}` : a.classId);
  const fromKey = new Map(school.classes.flatMap((c): [string, Audience][] => [[c.id, { classId: c.id }], ...(c.groups ?? []).map((g): [string, Audience] => [`${c.id}/${g.id}`, { classId: c.id, groupId: g.id }])]));
  return (
    <div className="more">
      <div className="fields">
        <label>{t.subject}<select value={lesson.subjectId} onChange={(e) => patch((l) => ({ ...l, subjectId: e.target.value }))}>{school.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>{t.blocks}
          <input value={blocks ?? formatBlocks(lesson.blocks)} aria-invalid={!valid} onChange={(e) => setBlocks(e.target.value)} onBlur={saveBlocks} onKeyDown={(e) => e.key === 'Enter' && saveBlocks()} />
        </label>
        <p className="muted">{t.blocksHint}</p>
        <label>{t.week}
          <select value={lesson.week ?? ''} onChange={(e) => patch((l) => { const { week: _, ...rest } = l; return e.target.value ? { ...rest, week: e.target.value as 'A' | 'B' } : rest; })}><option value="">{t.everyWeek}</option><option value="A">A</option><option value="B">B</option></select>
        </label>
      </div>
      <div><h3>{t.students}</h3><Picks options={audience} value={lesson.audience.map(toKey)} onChange={(keys) => patch((l) => ({ ...l, audience: keys.map((k) => fromKey.get(k)!) }))} /></div>
      <div><h3>{t.teachers}</h3><Picks options={school.teachers} value={lesson.teacherIds} onChange={(teacherIds) => patch((l) => ({ ...l, teacherIds }))} /></div>
      <div><h3>{t.anyRoom}</h3><Picks options={school.rooms} value={lesson.roomIds ?? []} onChange={(roomIds) => patch((l) => ({ ...l, roomIds }))} /></div>
    </div>
  );
}

function Times({ school }: { school: School }) {
  const { t } = useI18n();
  const patchPeriod = (i: number, change: object, tag: string): void => update((s) => ({ ...s, periods: s.periods.map((p, k) => (k === i ? { ...p, ...change } : p)) }), tag);
  return (
    <>
      <h2>{t.times}</h2>
      <div className="more">
        <div>
          {school.days.map((d, i) => (
            <div key={i} className="line">
              <input aria-label={t.name} value={d.name} onChange={(e) => update((s) => ({ ...s, days: s.days.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) }), `day${i}`)} />
              <button className="quiet" disabled={school.days.length < 2} aria-label={`${t.remove} ${d.name}`} onClick={() => update((s) => removeTime(s, 0, i))}>×</button>
            </div>
          ))}
          <button disabled={school.days.length >= 7} onClick={() => update((s) => {
            const weekday = ([1, 2, 3, 4, 5, 6, 7].find((w) => w > Math.max(0, ...s.days.map((d) => d.weekday ?? 0))));
            return { ...s, days: [...s.days, { name: weekday ? new Date(Date.UTC(2024, 0, weekday)).toLocaleDateString(document.documentElement.lang, { weekday: 'long', timeZone: 'UTC' }) : String(s.days.length + 1), ...(weekday ? { weekday } : {}) }] };
          })}>{t.addDay}</button>
        </div>
        <div>
          {school.periods.map((p, i) => (
            <div key={i} className="line">
              <input className="narrow" aria-label={t.name} value={p.name} onChange={(e) => patchPeriod(i, { name: e.target.value }, `pn${i}`)} />
              <input type="time" aria-label={t.start} value={p.start ?? ''} onChange={(e) => patchPeriod(i, { start: e.target.value }, `ps${i}`)} />
              <input type="time" aria-label={t.end} value={p.end ?? ''} onChange={(e) => patchPeriod(i, { end: e.target.value }, `pe${i}`)} />
              <label className="check"><input type="checkbox" checked={!!p.breakAfter} onChange={(e) => patchPeriod(i, { breakAfter: e.target.checked }, '')} />{t.breakAfter}</label>
              <button className="quiet" disabled={school.periods.length < 2} aria-label={`${t.remove} ${p.name}`} onClick={() => update((s) => removeTime(s, 1, i))}>×</button>
            </div>
          ))}
          <button disabled={school.periods.length >= 24} onClick={() => update((s) => ({ ...s, periods: [...s.periods, { name: String(s.periods.length + 1) }] }))}>{t.addPeriod}</button>
        </div>
      </div>
    </>
  );
}
