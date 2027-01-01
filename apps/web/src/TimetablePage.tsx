import {
  applyMove, audienceLabel, breakName, byId, cellsFor, describeFinding, describeRule, lessonLabel, moveOptions, placementKey, roomsFor, ruleTitle,
  type Cell, type Finding, type MoveOption, type PlanCheck, type School, type ViewKind,
} from 'bellwerk';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from './i18n';
import { update } from './store';

interface Props {
  school: School;
  check: PlanCheck;
  findings: Finding[];
}
interface Picked {
  lessonId: string;
  block: number;
}

const samePick = (a: Picked | undefined, b: Picked): boolean => a?.lessonId === b.lessonId && a.block === b.block;

export function TimetablePage({ school, check, findings }: Props) {
  const { t, m, f } = useI18n();
  const [kind, setKind] = useState<ViewKind>('class');
  const [ids, setIds] = useState<Partial<Record<ViewKind, string>>>({});
  const [picked, setPicked] = useState<Picked>();
  const [search, setSearch] = useState('');
  const [week, setWeek] = useState<'' | 'A' | 'B'>('');
  const [hover, setHover] = useState<string>();

  const lists = { class: school.classes, teacher: school.teachers, room: school.rooms };
  const list = lists[kind];
  const current = list.find((x) => x.id === ids[kind]) ?? list[0];
  const twoWeeks = school.lessons.some((l) => l.week);
  const cells = useMemo(() => (current ? cellsFor(school, kind, current.id).filter((c) => !week || !c.week || c.week === week) : []), [school, kind, current, week]);
  const lessons = useMemo(() => byId(school.lessons), [school.lessons]);
  // Duties are recurring teacher assignments, independent of lesson week A/B.
  const duties = new Map<number, Map<number, string[]>>();
  if (kind === 'teacher' && current) {
    const posts = byId(school.dutyPosts ?? []);
    for (const duty of school.duties ?? []) {
      const post = posts.get(duty.postId);
      if (duty.teacherId !== current.id || !post) continue;
      let days = duties.get(post.after);
      if (!days) duties.set(post.after, (days = new Map()));
      let names = days.get(duty.day);
      if (!names) days.set(duty.day, (names = []));
      names.push(post.name || t.duties);
    }
  }
  const rows = ['auto'];
  const periodRows: number[] = [];
  const dutyRows = new Map<number, number>();
  const addDutyRow = (after: number) => {
    if (!duties.has(after)) return;
    dutyRows.set(after, rows.length + 1);
    rows.push('minmax(26px, auto)');
  };
  addDutyRow(-1);
  for (let pi = 0; pi < school.periods.length; pi++) {
    periodRows.push(rows.length + 1);
    rows.push('56px');
    addDutyRow(pi);
  }


  const pickedLesson = picked ? lessons.get(picked.lessonId) : undefined;
  const valid = !!pickedLesson && picked!.block < pickedLesson.blocks.length;
  const options = useMemo(() => {
    const map = new Map<string, MoveOption>();
    if (picked && valid) for (const o of moveOptions(school, picked.lessonId, picked.block)) map.set(`${o.day}:${o.period}`, o);
    return map;
  }, [school, picked, valid]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => void (e.key === 'Escape' && setPicked(undefined));
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** Lessons in a clash, by who has it: a clash of rooms matters in every view. */
  const clashing = useMemo(() => {
    const set = new Set<string>();
    for (const c of check.clashes) for (const l of c.lessonIds) set.add(`${l} ${c.day}:${c.period}`);
    for (const b of [...check.blocked, ...check.acrossBreak]) set.add(`${b.lessonId} ${b.day}:${b.period}`);
    return set;
  }, [check]);
  const badges = useMemo(() => {
    const n = new Map<string, number>();
    const add = (id: string | undefined): void => void (id && n.set(id, (n.get(id) ?? 0) + 1));
    for (const c of check.clashes) add(c.id);
    for (const b of check.blocked) add(b.id);
    for (const b of check.acrossBreak) lessons.get(b.lessonId)?.teacherIds.forEach(add);
    for (const b of check.broken) if (b.required) { add(b.who.teacherId); b.who.classIds?.forEach(add); }
    for (const u of check.unplaced) {
      const l = lessons.get(u.lessonId);
      l?.teacherIds.forEach(add);
      new Set(l?.audience.map((a) => a.classId)).forEach(add);
    }
    return n;
  }, [check, lessons]);

  const unplaced = check.unplaced.filter((u) => {
    const l = lessons.get(u.lessonId)!;
    if (kind === 'class') return l.audience.some((a) => a.classId === current?.id);
    if (kind === 'teacher') return l.teacherIds.includes(current?.id ?? '');
    return roomsFor(l, u.block).includes(current?.id ?? '');
  });

  const move = (option: MoveOption): void => {
    if (!picked) return;
    update((s) => ({ ...s, plan: applyMove(s, picked.lessonId, picked.block, option) }));
    setPicked(undefined);
    setHover(undefined);
  };
  const verdict = (o: MoveOption): { tone: 'good' | 'warn' | 'bad'; text: string } => {
    if (o.clashes.length) return { tone: 'bad', text: f(t.takenBy, { names: o.clashes.map((l) => lessonLabel(school, l)).join(', ') }) };
    if (o.impossible) return { tone: 'bad', text: t.blockedTime };
    if (o.noRoom) return { tone: 'warn', text: t.noRoom };
    if (o.required > 0) return { tone: 'warn', text: t.breaksRule };
    if (o.required < 0 || o.wishes < 0) return { tone: 'good', text: t.better };
    return { tone: 'good', text: o.wishes > 0 ? t.worse : t.same };
  };

  const shown = list.filter((x) => `${x.name} ${x.short ?? ''}`.toLowerCase().includes(search.toLowerCase()));
  const placement = picked && school.plan.find((p) => p.lessonId === picked.lessonId && p.block === picked.block);
  const hovered = hover ? options.get(hover) : undefined;

  const problems = [
    ...check.clashes.filter((c) => c.id === current?.id).map((c) => `${school.days[c.day]!.name} ${school.periods[c.period]!.name}: ${c.lessonIds.map((l) => lessonLabel(school, l)).join(' / ')}`),
    ...check.blocked.filter((c) => c.id === current?.id).map((c) => `${school.days[c.day]!.name} ${school.periods[c.period]!.name}: ${lessonLabel(school, c.lessonId)}, ${t.blockedTime}`),
    ...check.acrossBreak.filter((b) => cells.some((c) => c.lessonId === b.lessonId)).map((b) => `${school.days[b.day]!.name} ${school.periods[b.period]!.name}: ${lessonLabel(school, b.lessonId)}, ${t.acrossBreak}`),
    ...check.broken
      .filter((b) => b.who.teacherId === current?.id || b.who.classIds?.includes(current?.id ?? '') || b.who.lessonIds?.some((l) => cells.some((c) => c.lessonId === l)))
      .map((b) => {
        const rule = school.rules.find((r) => r.id === b.ruleId)!;
        const where = b.slots[0] ? `${school.days[b.slots[0][0]]!.name} ${school.periods[b.slots[0][1]]!.name}` : '';
        const what = b.who.lessonIds ? `${lessonLabel(school, b.who.lessonIds[0]!)}: ` : '';
        return `${where ? `${where}: ` : ''}${what}${ruleTitle(b.type, m)}. ${describeRule(school, rule, m)}${b.required ? '' : ` (${t.wish})`}`;
      }),
  ];

  /** Who has something to fix, for those who look at someone else's timetable. */
  const elsewhere = (): string => {
    const nameOf = (id: string): string | undefined => [...school.classes, ...school.teachers, ...school.rooms].find((x) => x.id === id)?.name;
    const names = [
      ...[...check.clashes, ...check.blocked].map((c) => nameOf(c.id)),
      ...check.acrossBreak.map((b) => lessonLabel(school, b.lessonId)),
      ...check.broken.filter((b) => b.required).map(({ who }) => (who.lessonIds ? lessonLabel(school, who.lessonIds[0]!) : nameOf(who.teacherId ?? who.classIds?.[0] ?? ''))),
    ];
    const list = [...new Set(names.filter((n) => n !== undefined))];
    return `${list.slice(0, 5).join(', ')}${list.length > 5 ? ' …' : ''}`;
  };

  const card = (c: Cell) => {
    const p = school.plan.find((x) => x.lessonId === c.lessonId && x.block === c.block);
    const clash = Array.from({ length: c.length }, (_, k) => clashing.has(`${c.lessonId} ${c.day}:${c.period + k}`)).some(Boolean);
    const lines = [kind !== 'class' ? c.audience : '', kind !== 'teacher' ? c.teachers : '', kind !== 'room' ? c.room : '', kind === 'class' ? c.audience : ''].filter(Boolean);
    // The picked card covers the slots under it: the slot at the pointer is a target unless the block already starts there.
    const under = (e: React.MouseEvent): MoveOption | undefined => {
      const key = samePick(picked, c) ? document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.hasAttribute('data-slot'))?.getAttribute('data-slot') : undefined;
      return key && key !== `${c.day}:${c.period}` ? options.get(key) : undefined;
    };
    return (
      <button
        key={placementKey(c)}
        className={`card${samePick(picked, c) ? ' picked' : ''}${clash ? ' clash' : ''}`}
        style={{ '--c': c.color ?? '#7b8794' } as React.CSSProperties}
        aria-pressed={samePick(picked, c)}
        draggable
        onDragStart={(e) => { e.dataTransfer.setData('text/plain', placementKey(c)); e.dataTransfer.effectAllowed = 'move'; setPicked({ lessonId: c.lessonId, block: c.block }); }}
        onDragOver={(e) => { const o = under(e); if (o) { e.preventDefault(); setHover(`${o.day}:${o.period}`); } }}
        onDrop={(e) => { const o = under(e); if (o) { e.preventDefault(); move(o); } }}
        onClick={(e) => { e.stopPropagation(); const o = under(e); if (o) move(o); else setPicked(samePick(picked, c) ? undefined : { lessonId: c.lessonId, block: c.block }); }}
      >
        <b>{c.subject}{p?.locked && <span title={t.lock} aria-label={t.lock}> ⚿</span>}{c.week && <i>{c.week}</i>}</b>
        <span>{lines.join(' · ')}</span>
      </button>
    );
  };

  if (!school.lessons.length && !school.duties?.length) return <p className="empty">{t.noLessons}</p>;

  return (
    <div className="split">
      <aside className="side">
        <div className="tabs" role="tablist">
          {(['class', 'teacher', 'room'] as const).map((k) => (
            <button key={k} role="tab" aria-selected={kind === k} onClick={() => { setKind(k); setSearch(''); }}>{{ class: t.classes, teacher: t.teachers, room: t.rooms }[k]}</button>
          ))}
        </div>
        {list.length > 12 && <input type="search" placeholder={t.search} aria-label={t.search} value={search} onChange={(e) => setSearch(e.target.value)} />}
        <ul className="list">
          {shown.map((x) => (
            <li key={x.id}>
              <button aria-current={x.id === current?.id ? 'true' : undefined} onClick={() => setIds({ ...ids, [kind]: x.id })}>
                <span>{x.name}</span>
                {badges.has(x.id) && <em className="badge">{badges.get(x.id)}</em>}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="plan">
        {findings.length > 0 && (
          <div className="notice bad">
            <b>{t.cantWork}</b>
            <p>{t.cantWorkHint}</p>
            <ul>{findings.slice(0, 6).map((x, i) => <li key={i}>{describeFinding(school, x, m)}</li>)}</ul>
          </div>
        )}
        <div className="row head">
          <h2>{current?.name}</h2><span className="grow" />
          {twoWeeks && (
            <div className="tabs" role="group" aria-label={t.week}>
              {(['', 'A', 'B'] as const).map((w) => <button key={w} aria-pressed={week === w} onClick={() => setWeek(w)}>{w ? `${t.week} ${w}` : t.bothWeeks}</button>)}
            </div>
          )}
        </div>
        <div className="grid-scroll">
          <div className="grid" style={{ minWidth: 74 + 118 * school.days.length, gridTemplateColumns: `72px repeat(${school.days.length}, minmax(118px, 1fr))`, gridTemplateRows: rows.join(' ') }}>
            <div className="corner" />
            {school.days.map((d, i) => <div key={i} className="day">{d.name}</div>)}
            {school.periods.map((p, pi) => (
              <div key={pi} className="period" style={{ gridRow: periodRows[pi], gridColumn: 1 }}>
                <b>{p.name}</b>
                {p.start && <small>{p.start}</small>}
              </div>
            ))}
            {school.periods.flatMap((p, pi) =>
              school.days.map((d, di) => {
                const key = `${di}:${pi}`;
                const option = options.get(key);
                const v = option && verdict(option);
                const blocked = (current as { blocked?: [number, number][] } | undefined)?.blocked?.some(([a, b]) => a === di && b === pi);
                return (
                  <div
                    key={key}
                    data-slot={key}
                    className={`slot${blocked ? ' blocked' : ''}${v ? ` ${v.tone}` : ''}${p.breakAfter ? ' break' : ''}`}
                    style={{ gridRow: periodRows[pi], gridColumn: di + 2 }}
                    onDragOver={(e) => { if (option) { e.preventDefault(); setHover(key); } }}
                    onDrop={(e) => { e.preventDefault(); if (option) move(option); }}
                    onMouseEnter={() => option && setHover(key)}
                  >
                    {option && (
                      <button className="target" title={v!.text} aria-label={`${d.name} ${p.name}: ${v!.text}`} onClick={() => move(option)} />
                    )}
                  </div>
                );
              }),
            )}
            {Array.from(dutyRows, ([after, row]) => (
              <div key={`duty-label-${after}`} className="duty-time" style={{ gridRow: row, gridColumn: 1 }} title={t.duties}>{breakName(school, after, m)}</div>
            ))}
            {Array.from(dutyRows, ([after, row]) => school.days.map((day, di) => {
              const names = duties.get(after)?.get(di);
              return (
                <div key={`duty-${after}-${di}`} className="duty-cell" style={{ gridRow: row, gridColumn: di + 2 }}>
                  {!!names?.length && (
                    <ul className="duty-markers" aria-label={`${day.name}, ${breakName(school, after, m)}: ${t.duties}`}>
                      {names.map((name, i) => <li key={i}><span className="duty-label">{t.duties}: </span>{name}</li>)}
                    </ul>
                  )}
                </div>
              );
            }))}
            {school.days.map((_, di) => packDay(cells.filter((c) => c.day === di)).map(({ from, to, lanes }) => (
              <div key={`${di}-${from}`} className={`stack${picked ? ' picking' : ''}`} style={{ gridColumn: di + 2, gridRow: `${periodRows[from]} / ${periodRows[to - 1]! + 1}`, gridTemplateRows: dutyRows.size ? 'subgrid' : `repeat(${to - from}, 1fr)`, gridTemplateColumns: `repeat(${lanes.length}, 1fr)` }}>
                {lanes.flatMap((lane, li) => lane.map((c) => (
                  <div key={placementKey(c)} style={{ gridColumn: li + 1, gridRow: `${periodRows[c.period]! - periodRows[from]! + 1} / ${periodRows[c.period + c.length - 1]! - periodRows[from]! + 2}` }}>{card(c)}</div>
                )))}
              </div>
            )))}
          </div>
        </div>
        {unplaced.length > 0 && (
          <div className="tray">
            <h3>{t.notPlaced}</h3>
            <div className="row">
              {unplaced.map((u) => {
                const l = lessons.get(u.lessonId)!;
                const s = school.subjects.find((x) => x.id === l.subjectId);
                return (
                  <div key={placementKey(u)} className="tray-card">
                    {card({ lessonId: u.lessonId, block: u.block, day: -1, period: 0, length: l.blocks[u.block]!, subject: `${s?.name ?? ''}${l.blocks[u.block]! > 1 ? ` ×${l.blocks[u.block]}` : ''}`, ...(s?.color ? { color: s.color } : {}), ...(l.week ? { week: l.week } : {}),
                      audience: kind === 'class' ? '' : l.audience.map((a) => audienceLabel(school, a)).join(', '), teachers: l.teacherIds.map((x) => school.teachers.find((y) => y.id === x)?.name ?? '').join(', '), room: '' })}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <aside className="detail" aria-live="polite">
        {picked && valid ? (
          <>
            <h3>{lessonLabel(school, picked.lessonId)}</h3>
            <p>{pickedLesson.teacherIds.map((x) => school.teachers.find((y) => y.id === x)?.name).join(', ')}</p>
            {placement && <p>{school.days[placement.day]!.name}, {school.periods[placement.period]!.name}{pickedLesson.week ? ` · ${t.week} ${pickedLesson.week}` : ''}</p>}
            <p className="muted">{hovered ? `${school.days[hovered.day]!.name} ${school.periods[hovered.period]!.name}: ${verdict(hovered).text}` : t.moveHint}</p>
            {placement && (
              <>
                {roomsFor(pickedLesson, picked.block).length > 0 && (
                  <label>{t.room}
                    <select
                      value={placement.roomId ?? ''}
                      onChange={(e) => update((s) => ({ ...s, plan: s.plan.map((p) => (samePick(picked, p) ? { ...p, roomId: e.target.value } : p)) }))}
                    >
                      {!placement.roomId && <option value="" />}
                      {[...new Set([...(placement.roomId ? [placement.roomId] : []), ...roomsFor(pickedLesson, picked.block)])].map((r) => <option key={r} value={r}>{school.rooms.find((x) => x.id === r)?.name}</option>)}
                    </select>
                  </label>
                )}
                <div className="row">
                  <button onClick={() => update((s) => ({ ...s, plan: s.plan.map((p) => { if (!samePick(picked, p)) return p; const { locked, ...rest } = p; return locked ? rest : { ...rest, locked: true }; }) }))}>{placement.locked ? t.unlock : t.lock}</button>
                  <button onClick={() => { update((s) => ({ ...s, plan: s.plan.filter((p) => !samePick(picked, p)) })); setPicked(undefined); }}>{t.takeOut}</button>
                </div>
              </>
            )}
            <button className="link" onClick={() => setPicked(undefined)}>{t.close}</button>
          </>
        ) : (
          <>
            <h3>{t.problems}</h3>
            {problems.length ? <ul className="problems">{problems.slice(0, 30).map((p, i) => <li key={i}>{p}</li>)}</ul> : <p className="muted">{unplaced.length ? f(t.nUnplaced, { n: unplaced.length }) : elsewhere() ? f(t.problemsAt, { names: elsewhere() }) : t.noProblems}</p>}
            <p className="muted">{t.pickLesson}</p>
          </>
        )}
      </aside>
    </div>
  );
}

/** Splits a day into runs of overlapping lessons and puts parallel ones side by side. */
function packDay(cells: Cell[]): { from: number; to: number; lanes: Cell[][] }[] {
  const out: { from: number; to: number; lanes: Cell[][] }[] = [];
  for (const c of [...cells].sort((a, b) => a.period - b.period || b.length - a.length)) {
    let run = out[out.length - 1];
    if (!run || c.period >= run.to) out.push((run = { from: c.period, to: c.period, lanes: [] }));
    run.to = Math.max(run.to, c.period + c.length);
    const lane = run.lanes.find((l) => { const last = l[l.length - 1]!; return last.period + last.length <= c.period; });
    if (lane) lane.push(c);
    else run.lanes.push([c]);
  }
  return out;
}
