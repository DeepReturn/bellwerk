import { audienceLabel, breakName, dayIndexOf, exportCoversHtml, freeRooms, fromUtc, openDuties, openLessons, isAway, isVoid, proposeCovers, proposeDutyCovers, rankDutySubstitutes, rankSubstitutes, weekOf, type Absence, type Cover, type OpenLesson, type School } from 'bellwerk';
import { useMemo, useState } from 'react';
import { useI18n } from './i18n';
import { newId, printPage, update } from './store';

const today = (): string => { const d = new Date(); return fromUtc(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); };
const isDate = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export function CoverPage({ school }: { school: School }) {
  const { t, m, d, language } = useI18n();
  const [date, setDate] = useState(() => (school.termStart && today() < school.termStart ? school.termStart : today()));
  const [openKey, setOpenKey] = useState<string>();
  const day = isDate(date) ? dayIndexOf(school, date) : -1;
  const open = useMemo(() => (day >= 0 ? openLessons(school, date) : []), [school, date, day]);
  const duties = useMemo(() => (day >= 0 ? openDuties(school, date) : []), [school, date, day]);
  const absences = (school.absences ?? []).filter((a) => a.from <= date && date <= a.to);
  const lists = { teacher: school.teachers, class: school.classes, room: school.rooms };
  const nameOf = (kind: Absence['kind'], id: string | undefined): string => lists[kind].find((x) => x.id === id)?.name ?? '';
  const week = isDate(date) ? weekOf(school, date) : undefined;

  const print = (): void => {
    printPage(exportCoversHtml(school, date, { messages: m, language }));
  };
  const periods = (o: OpenLesson): string => { const a = school.periods[o.placement.period]!.name; return o.length > 1 ? `${a}–${school.periods[o.placement.period + o.length - 1]!.name}` : a; };

  /** Periods stand next to the day they count for. */
  const spanOf = (a: Absence): string => {
    const [first, last] = [a.firstPeriod, a.lastPeriod].map((p) => (p === undefined ? '' : (school.periods[p]?.name ?? '')));
    if (a.from === a.to) return !first && !last ? t.wholeDay : `${first || school.periods[0]!.name}–${last || school.periods.at(-1)!.name}`;
    return `${d(a.from)}${first && ` (${t.firstPeriod} ${first})`} – ${d(a.to)}${last && ` (${t.lastPeriod} ${last})`}`;
  };
  return (
    <div className="narrow-page">
      <div className="row head">
        <h2>{t.substitutions}</h2>
        <input type="date" aria-label={t.date} value={date} onChange={(e) => setDate(e.target.value)} />
        <span className="muted">{day >= 0 ? school.days[day]!.name : ''}{week ? ` · ${t.week} ${week}` : ''}</span>
        <span className="grow" />
        <button disabled={!open.length && !duties.length} onClick={print}>{t.print}</button>
        <button className="primary" disabled={open.every((o) => o.solved) && duties.every((d) => d.cover)} onClick={() => update((s) => { const duty = proposeDutyCovers(s, date); return { ...s, covers: [...(s.covers ?? []).filter((c) => !isVoid(s, c)), ...proposeCovers(s, date)], dutyCovers: [...(s.dutyCovers ?? []).filter((c) => !duty.some((d) => d.date === c.date && d.postId === c.postId && d.absentTeacherId === c.absentTeacherId)), ...duty] }; })}>{t.propose}</button>
      </div>
      {!school.weekAStart && school.lessons.some((l) => l.week) && <p className="row"><label>{t.weekA}<input type="date" onChange={(e) => isDate(e.target.value) && update((s) => ({ ...s, weekAStart: e.target.value }))} /></label><span className="muted">{t.weekAMissing}</span></p>}
      {day < 0 && <p className="empty">{t.noSchool}</p>}
      {day >= 0 && (
        <>
          <h3>{t.absences}</h3>
          <ul className="rows">
            {absences.map((a) => (
              <li key={a.id}><div className="line">
                <b className="cell-subject">{nameOf(a.kind, a.refId)}</b>
                <span className="muted grow">{spanOf(a)}{a.reason ? ` · ${a.reason}` : ''}</span>
                <button className="quiet" aria-label={`${t.remove} ${nameOf(a.kind, a.refId)}`} onClick={() => update((s) => withoutAbsence(s, a))}>×</button>
              </div></li>
            ))}
          </ul>
          <AbsenceForm key={date} school={school} date={date} />
          <h3>{t.toCover}</h3>
          {!open.length && <p className="empty">{absences.length ? t.noProblems : t.nothing}</p>}
          <ul className="rows">
            {open.map((o) => {
              const key = `${o.lesson.id}#${o.placement.block}`;
              return (
                <li key={key} className={openKey === key ? 'open' : ''}>
                  <div className="line">
                    <b className="cell-period">{periods(o)}</b>
                    <span className="cell-subject">{school.subjects.find((s) => s.id === o.lesson.subjectId)?.name}</span>
                    <span className="cell-who">{o.lesson.audience.map((a) => audienceLabel(school, a)).join(', ')}</span>
                    <span className="grow">{o.covers.map((c) => describe(c)).join(', ') || <span className="muted">{o.absentTeacherIds.map((x) => nameOf('teacher', x)).join(', ')}{o.roomMissing ? nameOf('room', o.placement.roomId) : ''}</span>}</span>
                    <span className={`chip ${o.solved ? 'good' : 'bad'}`}>{o.solved ? t.solved : t.open}</span>
                    <button aria-expanded={openKey === key} onClick={() => setOpenKey(openKey === key ? undefined : key)}>{openKey === key ? t.done : t.change}</button>
                  </div>
                  {openKey === key && <Choices school={school} open={o} />}
                </li>
              );
            })}
          </ul>
          {duties.length > 0 && <h3>{t.duties}</h3>}
          <ul className="rows">
            {duties.map((d) => (
              <li key={`${d.post.id}#${d.absentTeacherId}`}><div className="line">
                <b className="cell-subject">{breakName(school, d.post.after, m)}</b>
                <span className="cell-who">{d.post.name}</span>
                <span className="grow muted">{m.words.insteadOf} {nameOf('teacher', d.absentTeacherId)}</span>
                <select aria-label={`${d.post.name} ${m.words.insteadOf} ${nameOf('teacher', d.absentTeacherId)}`} value={d.cover?.teacherId ?? ''} onChange={(e) => update((s) => ({ ...s, dutyCovers: [...(s.dutyCovers ?? []).filter((c) => c.date !== date || c.postId !== d.post.id || c.absentTeacherId !== d.absentTeacherId), ...(e.target.value ? [{ date, postId: d.post.id, absentTeacherId: d.absentTeacherId, teacherId: e.target.value }] : [])] }))}>
                  <option value="">{t.none}</option>
                  {d.cover && <option value={d.cover.teacherId}>{nameOf('teacher', d.cover.teacherId)}</option>}
                  {rankDutySubstitutes(school, d).filter((c) => c.teacherId !== d.cover?.teacherId).map((c) => <option key={c.teacherId} value={c.teacherId}>{nameOf('teacher', c.teacherId)}</option>)}
                </select>
                <span className={`chip ${d.cover ? 'good' : 'bad'}`}>{d.cover ? t.solved : t.open}</span>
              </div></li>
            ))}
          </ul>
        </>
      )}
    </div>
  );

  function describe(c: Cover): string {
    if (c.kind === 'substitute') return `${nameOf('teacher', c.teacherId)} ${m.words.insteadOf} ${nameOf('teacher', c.absentTeacherId)}`;
    return c.kind === 'room' ? `${m.covers.room}: ${nameOf('room', c.roomId)}` : m.covers[c.kind];
  }
}

/** Takes back an absence together with the substitutions that were only made for it. */
function withoutAbsence(s: School, a: Absence): School {
  const next: School = { ...s, absences: s.absences!.filter((x) => x.id !== a.id) };
  const only: School = { ...s, absences: [a] };
  next.covers = s.covers?.filter((c) => {
    const lesson = s.lessons.find((l) => l.id === c.lessonId);
    const p = s.plan.find((x) => x.lessonId === c.lessonId && x.block === c.block);
    if (!lesson || !p) return true;
    const away = (of: School, kind: Absence['kind'], id: string | undefined): boolean => !!id && isAway(of, kind, id, c.date, p.period, lesson.blocks[c.block] ?? 1);
    const hit = (of: School): boolean => lesson.teacherIds.some((t) => away(of, 'teacher', t)) || away(of, 'room', p.roomId);
    // A substitute goes with the teacher it replaces, anything else when the lesson needs nothing any more.
    if (c.kind === 'substitute' && c.absentTeacherId) return !away(only, 'teacher', c.absentTeacherId) || away(next, 'teacher', c.absentTeacherId);
    return !hit(only) || hit(next);
  });
  if (a.kind === 'teacher')
    next.dutyCovers = s.dutyCovers?.filter((c) => !(c.absentTeacherId === a.refId && c.date >= a.from && c.date <= a.to && !next.absences!.some((x) => x.kind === 'teacher' && x.refId === a.refId && x.from <= c.date && c.date <= x.to)));
  return next;
}

function AbsenceForm({ school, date }: { school: School; date: string }) {
  const { t } = useI18n();
  const [kind, setKind] = useState<Absence['kind']>('teacher');
  const [refId, setRefId] = useState('');
  const [to, setTo] = useState(date);
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [reason, setReason] = useState('');
  const list = { teacher: school.teachers, class: school.classes, room: school.rooms }[kind];
  return (
    <form className="row add-form" onSubmit={(e) => {
      e.preventDefault();
      const absence: Absence = { id: newId('a'), kind, refId, from: date, to: isDate(to) && to > date ? to : date, ...(first !== '' ? { firstPeriod: Number(first) } : {}), ...(last !== '' && !(to <= date && Number(last) < Number(first)) ? { lastPeriod: Number(last) } : {}), ...(reason ? { reason } : {}) };
      update((s) => ({ ...s, absences: [...(s.absences ?? []), absence] }));
      setRefId('');
      setReason('');
    }}>
      <label>{t.absent}<select value={kind} onChange={(e) => { setKind(e.target.value as Absence['kind']); setRefId(''); }}><option value="teacher">{t.teacher}</option><option value="class">{t.class}</option><option value="room">{t.room}</option></select></label>
      <label>{t.name}<select required value={refId} onChange={(e) => setRefId(e.target.value)}><option value="" />{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>{t.to}<input type="date" min={date} max="9999-12-31" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      <label>{t.firstPeriod}<select value={first} onChange={(e) => { setFirst(e.target.value); if (to <= date && last !== '' && Number(e.target.value) > Number(last)) setLast(''); }}><option value="">{t.wholeDay}</option>{school.periods.map((p, i) => <option key={i} value={i}>{p.name}</option>)}</select></label>
      <label>{t.lastPeriod}<select value={last} onChange={(e) => setLast(e.target.value)}><option value="">{t.wholeDay}</option>{school.periods.map((p, i) => <option key={i} value={i} disabled={to <= date && first !== '' && i < Number(first)}>{p.name}</option>)}</select></label>
      <label>{t.reason}<input value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      <button>{t.addAbsence}</button>
    </form>
  );
}

function Choices({ school, open }: { school: School; open: OpenLesson }) {
  const { t, m, f } = useI18n();
  const { date, lesson, placement } = open;
  const same = (c: Cover): boolean => c.date === date && c.lessonId === lesson.id && c.block === placement.block;
  const put = (cover: Cover, replaces: (c: Cover) => boolean): void =>
    update((s) => ({ ...s, covers: [...(s.covers ?? []).filter((c) => !(same(c) && replaces(c))), cover] }));
  const base = { date, lessonId: lesson.id, block: placement.block };
  const ended = (c: Cover): boolean => c.kind === 'cancel' || c.kind === 'selfStudy';
  return (
    <div className="more">
      {open.absentTeacherIds.map((absent) => {
        const mine = (c: Cover): boolean => c.kind === 'substitute' && c.absentTeacherId === absent;
        const current = open.covers.find(mine);
        // Rank as if this choice were still open, so the current substitute stays in the list.
        const list = rankSubstitutes({ ...school, covers: (school.covers ?? []).filter((c) => !(same(c) && mine(c))) }, open);
        return (
          <div key={absent} className="candidates">
            <h3>{t.candidates} ({m.words.insteadOf} {school.teachers.find((x) => x.id === absent)?.name})</h3>
            {!list.length && <p>{t.noCandidates}</p>}
            {list.slice(0, 8).map((c) => (
              <button key={c.teacherId} className="candidate" aria-pressed={current?.teacherId === c.teacherId} onClick={() => put({ ...base, kind: 'substitute', absentTeacherId: absent, teacherId: c.teacherId }, (x) => mine(x) || ended(x))}>
                <b>{school.teachers.find((x) => x.id === c.teacherId)?.name}</b>
                <span>{c.reasons.map((r) => m.reasons[r]).join(', ')}</span>
                <small>{f(t.nCovers, { n: c.recentCovers })}</small>
              </button>
            ))}
          </div>
        );
      })}
      <div className="fields">
        <label>{t.room}
          <select value={open.covers.find((c) => c.kind === 'room')?.roomId ?? ''} onChange={(e) => e.target.value ? put({ ...base, kind: 'room', roomId: e.target.value }, (c) => c.kind === 'room') : update((s) => ({ ...s, covers: s.covers?.filter((c) => !(same(c) && c.kind === 'room')) }))}>
            <option value="">{school.rooms.find((r) => r.id === placement.roomId)?.name ?? t.none}</option>
            {freeRooms(school, open).filter((r) => r !== placement.roomId).map((r) => <option key={r} value={r}>{school.rooms.find((x) => x.id === r)?.name}</option>)}
          </select>
        </label>
        <div className="row">
          <button onClick={() => put({ ...base, kind: 'cancel' }, () => true)}>{t.cancelLesson}</button>
          <button onClick={() => put({ ...base, kind: 'selfStudy' }, (c) => c.kind !== 'room')}>{t.selfStudy}</button>
          {open.covers.length > 0 && <button className="quiet" onClick={() => update((s) => ({ ...s, covers: s.covers?.filter((c) => !same(c)) }))}>{t.remove}</button>}
        </div>
      </div>
    </div>
  );
}
