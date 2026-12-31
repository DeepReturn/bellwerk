import { breakName, dutyCandidates, dutyDays, dutyProblems, exportDutiesHtml, proposeDuties, type Duty, type DutyPost, type School } from 'bellwerk';
import { useMemo, useState } from 'react';
import { Picks } from './DataPage';
import { useI18n } from './i18n';
import { newId, printPage, update } from './store';

export function DutyPage({ school }: { school: School }) {
  const { t, m, f, language } = useI18n();
  const [openId, setOpenId] = useState<string>();
  const posts = school.dutyPosts ?? [];
  const duties = school.duties ?? [];
  const problems = useMemo(() => dutyProblems(school), [school]);
  const open = problems.reduce((n, p) => n + (p.code === 'open' ? p.missing : 0), 0);
  const nameOf = (id: string): string => school.teachers.find((x) => x.id === id)?.name ?? '';
  const patch = (id: string, change: Partial<DutyPost>, tag?: string): void =>
    update((s) => ({ ...s, dutyPosts: s.dutyPosts!.map((p) => { if (p.id !== id) return p; const next = { ...p, ...change }; if (!next.days) delete next.days; return next; }) }), tag);
  const add = (): void => {
    const id = newId('duty');
    const after = school.periods.findIndex((p) => p.breakAfter);
    update((s) => ({ ...s, dutyPosts: [...(s.dutyPosts ?? []), { id, name: '', after: Math.max(0, after) }] }));
    setOpenId(id);
  };
  const remove = (id: string): void =>
    update((s) => ({ ...s, dutyPosts: s.dutyPosts!.filter((p) => p.id !== id), duties: (s.duties ?? []).filter((d) => d.postId !== id), dutyCovers: (s.dutyCovers ?? []).filter((d) => d.postId !== id) }));
  const swap = (old: Duty | undefined, next: Duty | undefined): void =>
    update((s) => ({ ...s, duties: [...(s.duties ?? []).filter((d) => !old || d.postId !== old.postId || d.day !== old.day || d.teacherId !== old.teacherId), ...(next ? [next] : [])] }));
  const texts = problems.flatMap((p) => {
    if (p.code === 'open') return [];
    if (p.code === 'tooMany') return [f(t.dutyTooMany, { name: nameOf(p.teacherId), n: p.duties })];
    const post = posts.find((x) => x.id === p.postId)!;
    return [f(p.code === 'twice' ? t.dutyTwice : t.dutyNotThere, { name: nameOf(p.teacherId), when: `${school.days[p.day]!.name} ${breakName(school, post.after, m)}` })];
  });

  return (
    <div className="narrow-page">
      <div className="row head">
        <h2>{t.duties}</h2>
        {duties.length > 0 && <span className={open ? 'chip bad' : 'chip good'}>{open ? f(t.dutyOpen, { n: open }) : t.dutyFull}</span>}
        <span className="grow" />
        <button onClick={add}>{t.addPost}</button>
        <button disabled={!duties.length} onClick={() => printPage(exportDutiesHtml(school, { messages: m, language }))}>{t.print}</button>
        <button disabled={!duties.length} onClick={() => update((s) => ({ ...s, duties: [] }))}>{t.clear}</button>
        <button className="primary" disabled={!open || !school.plan.length} onClick={() => update((s) => ({ ...s, duties: proposeDuties(s) }))}>{t.shareOut}</button>
      </div>
      <p className="muted">{school.plan.length ? t.dutyHint : t.dutyNeedsPlan}</p>
      {texts.length > 0 && <ul className="notice bad">{[...new Set(texts)].map((x) => <li key={x}>{x}</li>)}</ul>}
      {!posts.length && <p className="empty">{t.noPosts}</p>}
      <ul className="rows duty-rows">
        {[...posts].sort((a, b) => a.after - b.after).map((post) => {
          const days = dutyDays(school, post);
          return (
            <li key={post.id} className={post.id === openId ? 'open' : ''}>
              <div className="line">
                <input className="wide" aria-label={t.name} placeholder={t.place} autoFocus={post.id === openId && !post.name} value={post.name} onChange={(e) => patch(post.id, { name: e.target.value }, `post${post.id}`)} />
                <select aria-label={t.when} value={post.after} onChange={(e) => patch(post.id, { after: Number(e.target.value) })}>
                  {[-1, ...school.periods.keys()].map((p) => <option key={p} value={p}>{breakName(school, p, m)}</option>)}
                </select>
                <label className="check">{t.people}<input className="narrow" type="number" min={1} max={50} value={post.people ?? 1} onChange={(e) => e.target.value && patch(post.id, { people: Math.min(50, Math.max(1, Math.round(Number(e.target.value)))) }, `people${post.id}`)} /></label>
                <span className="grow" />
                <button aria-expanded={post.id === openId} onClick={() => setOpenId(post.id === openId ? undefined : post.id)}>{post.id === openId ? t.done : t.dayPick}</button>
                <button className="quiet" title={t.remove} aria-label={`${t.remove} ${post.name}`} onClick={() => remove(post.id)}>×</button>
              </div>
              {post.id === openId && (
                <div className="more">
                  <Picks options={school.days.map((d, i) => ({ id: String(i), name: d.name }))} value={days.map(String)} onChange={(ids) => {
                    const chosen = ids.map(Number).sort((a, b) => a - b);
                    patch(post.id, { days: chosen });
                    update((s) => ({ ...s, duties: (s.duties ?? []).filter((d) => d.postId !== post.id || chosen.includes(d.day)) }));
                  }} />
                </div>
              )}
              <div className="duty-days">
                {days.map((day) => {
                  const here = duties.filter((d) => d.postId === post.id && d.day === day);
                  const free = dutyCandidates(school, post, day);
                  const seats = [...here, ...Array<undefined>(Math.max(0, (post.people ?? 1) - here.length)).fill(undefined)];
                  return (
                    <div key={day}>
                      <small>{school.days[day]!.name}</small>
                      {seats.map((d, i) => (
                        <select key={i} className={d ? '' : 'missing'} aria-label={`${post.name} ${school.days[day]!.name}${seats.length > 1 ? ` ${i + 1}` : ''}`} value={d?.teacherId ?? ''} onChange={(e) => swap(d, e.target.value ? { postId: post.id, day, teacherId: e.target.value } : undefined)}>
                          <option value="">{t.open}</option>
                          {d && <option value={d.teacherId}>{nameOf(d.teacherId)}</option>}
                          {free.map((c) => <option key={c.teacherId} value={c.teacherId}>{nameOf(c.teacherId)} ({c.duties})</option>)}
                        </select>
                      ))}
                    </div>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
