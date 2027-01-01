import { dayIndexOf, weekOf, showDate } from '../dates.js';
import { en, type Messages } from '../locales/en.js';
import { audienceLabel, type School } from '../model.js';
import { openDuties } from '../duties.js';
import { openLessons } from '../substitute.js';
import { breakName } from './duties.js';

export type ViewKind = 'class' | 'teacher' | 'room';

export interface Cell {
  lessonId: string;
  block: number;
  day: number;
  period: number;
  length: number;
  subject: string;
  color?: string;
  week?: 'A' | 'B';
  /** Who it is for. On a class page only what is special: the group, and other classes that join. */
  audience: string;
  teachers: string;
  room: string;
}

/** Everything one class, teacher or room has in the week plan. */
export function cellsFor(school: School, kind: ViewKind, id: string): Cell[] {
  const lessons = new Map(school.lessons.map((l) => [l.id, l]));
  return school.plan.flatMap((p) => {
    const l = lessons.get(p.lessonId);
    if (!l) return [];
    const mine =
      kind === 'class' ? l.audience.some((a) => a.classId === id) : kind === 'teacher' ? l.teacherIds.includes(id) : p.roomId === id;
    if (!mine) return [];
    const subject = school.subjects.find((s) => s.id === l.subjectId);
    const room = school.rooms.find((r) => r.id === p.roomId);
    // On the page of 7a, "French" says enough. "7a / French" is for everyone else.
    const own = kind === 'class' ? l.audience.filter((a) => a.classId === id && a.groupId).map((a) => school.classes.find((c) => c.id === id)?.groups?.find((g) => g.id === a.groupId)?.name ?? '') : [];
    const others = kind === 'class' ? [...new Set(l.audience.filter((a) => a.classId !== id).map((a) => a.classId))].map((c) => { const x = school.classes.find((y) => y.id === c); return x?.short ?? x?.name ?? c; }) : [];
    const audience = kind === 'class' ? [...own.filter((n) => n !== subject?.name), ...(others.length ? [`+ ${others.join(', ')}`] : [])].join(' ') : l.audience.map((a) => audienceLabel(school, a)).join(', ');
    return [
      {
        lessonId: l.id,
        block: p.block,
        day: p.day,
        period: p.period,
        length: l.blocks[p.block] ?? 1,
        subject: subject?.name ?? '',
        ...(subject?.color ? { color: subject.color } : {}),
        ...(l.week ? { week: l.week } : {}),
        audience,
        teachers: l.teacherIds.map((t) => { const x = school.teachers.find((y) => y.id === t); return x?.short ?? x?.name ?? ''; }).join(', '),
        room: room?.short ?? room?.name ?? '',
      },
    ];
  });
}

export const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const STYLE = `
*{box-sizing:border-box}body{font:14px/1.35 system-ui,sans-serif;color:#1c2430;margin:24px;background:#fff}
h1{font-size:22px;margin:0 0 4px}h2{font-size:18px;margin:0 0 10px}nav{margin:12px 0 28px;line-height:1.9}nav a{color:#1f5f8b;margin-right:12px}
section{break-after:page;margin-bottom:44px}table{border-collapse:collapse;width:100%;table-layout:fixed}
th,td{border:1px solid #c9d1da;padding:4px;vertical-align:top;text-align:left}thead th{background:#eef2f6}tbody th{width:80px;font-weight:600}
th:first-child{width:80px}th small{display:block;font-weight:400;color:#55606e}.cell{border-left:4px solid var(--c,#8b98a8);padding:2px 6px;margin-bottom:3px}
.cell b{display:block}.cell span{color:#55606e;font-size:12px}footer{color:#6b7685;font-size:12px}
@media print{body{margin:0}nav{display:none}}`;

export const page = (title: string, body: string, language: string): string =>
  `<!doctype html>\n<html lang="${escapeHtml(language)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body>\n${body}\n</body></html>\n`;

export const safeColor = (c: string | undefined): string => (c && /^#[0-9a-f]{3,8}$/i.test(c) ? ` style="--c:${c}"` : '');

function grid(school: School, kind: ViewKind, id: string, m: Messages): string {
  const cells = cellsFor(school, kind, id);
  const head = school.days.map((d) => `<th>${escapeHtml(d.name)}</th>`).join('');
  const rows = school.periods.map((p, pi) => {
    const tds = school.days.map((_, di) => {
      const here = cells.filter((c) => c.day === di && c.period <= pi && pi < c.period + c.length);
      const html = here.map((c) => {
        const detail = [c.audience, kind === 'teacher' ? '' : c.teachers, kind === 'room' ? '' : c.room, c.week ? `${m.words.week} ${c.week}` : ''];
        return `<div class="cell"${safeColor(c.color)}><b>${escapeHtml(c.subject)}</b><span>${escapeHtml(detail.filter(Boolean).join(' · '))}</span></div>`;
      });
      return `<td>${html.join('')}</td>`;
    });
    const time = p.start ? `<small>${escapeHtml(p.start)}${p.end ? `–${escapeHtml(p.end)}` : ''}</small>` : '';
    return `<tr><th>${escapeHtml(p.name)}${time}</th>${tds.join('')}</tr>`;
  });
  return `<table><thead><tr><th></th>${head}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

function dutyLine(school: School, teacherId: string, m: Messages): string {
  const mine = (school.duties ?? []).filter((d) => d.teacherId === teacherId).sort((a, b) => a.day - b.day);
  if (!mine.length) return '';
  const texts = mine.map((d) => {
    const post = school.dutyPosts?.find((p) => p.id === d.postId);
    return `${school.days[d.day]?.name ?? ''} ${post ? `${breakName(school, post.after, m)}, ${post.name}` : ''}`;
  });
  return `<p><b>${escapeHtml(m.words.duties)}:</b> ${escapeHtml(texts.join(' · '))}</p>`;
}

export interface HtmlOptions {
  kinds?: ViewKind[];
  messages?: Messages;
  language?: string;
}

/** One printable page with all timetables. Works without a server or any other file. */
export function exportHtml(school: School, options: HtmlOptions = {}): string {
  const m = options.messages ?? en;
  const kinds = options.kinds ?? ['class', 'teacher', 'room'];
  const lists = { class: school.classes, teacher: school.teachers, room: school.rooms };
  const titles = { class: m.words.classes, teacher: m.words.teachers, room: m.words.rooms };
  const nav = kinds
    .filter((k) => lists[k].length)
    .map((k) => `<div><b>${titles[k]}</b> ${lists[k].map((x, i) => `<a href="#${k}-${i}">${escapeHtml(x.short ?? x.name)}</a>`).join(' ')}</div>`)
    .join('');
  const sections = kinds
    .flatMap((k) => lists[k].map((x, i) => `<section id="${k}-${i}"><h2>${escapeHtml(x.name)}</h2>${grid(school, k, x.id, m)}${k === 'teacher' ? dutyLine(school, x.id, m) : ''}</section>`))
    .join('\n');
  const title = `${m.words.timetable} ${school.name}`;
  return page(title, `<h1>${escapeHtml(title)}</h1><nav>${nav}</nav>\n${sections}<footer>${m.words.made}</footer>`, options.language ?? 'en');
}

export interface CoverRow {
  period: string;
  audience: string;
  subject: string;
  kind: string;
  instead: string;
  absent: string;
  room: string;
  note: string;
  open: boolean;
}

/** The substitution list for one date, as it goes on the notice board. */
export function coverRows(school: School, date: string, m: Messages = en): CoverRow[] {
  const teacher = (id: string | undefined): string => school.teachers.find((t) => t.id === id)?.name ?? '';
  const room = (id: string | undefined): string => school.rooms.find((r) => r.id === id)?.name ?? '';
  const lessons = openLessons(school, date).map((o): CoverRow => {
    const main = o.covers.find((c) => c.kind !== 'room') ?? o.covers[0];
    const subs = o.covers.filter((c) => c.kind === 'substitute');
    const newRoom = o.covers.find((c) => c.roomId)?.roomId;
    const last = o.placement.period + o.length - 1;
    const name = (i: number): string => school.periods[i]?.name ?? String(i + 1);
    return {
      period: o.length > 1 ? `${name(o.placement.period)}–${name(last)}` : name(o.placement.period),
      audience: o.lesson.audience.map((a) => audienceLabel(school, a)).join(', '),
      subject: school.subjects.find((s) => s.id === o.lesson.subjectId)?.name ?? '',
      kind: main && o.solved ? m.covers[main.kind] : m.words.open,
      instead: subs.map((c) => teacher(c.teacherId)).join(', '),
      absent: o.absentTeacherIds.map(teacher).join(', '),
      room: room(newRoom ?? o.placement.roomId),
      note: o.covers.map((c) => c.note).filter(Boolean).join(', '),
      open: !o.solved,
    };
  });
  const duties = openDuties(school, date).map((o): CoverRow => ({
    period: breakName(school, o.post.after, m), audience: '', subject: m.words.duties, kind: o.cover ? m.covers.substitute : m.words.open,
    instead: teacher(o.cover?.teacherId), absent: teacher(o.absentTeacherId), room: o.post.name, note: '', open: !o.cover,
  }));
  return [...lessons, ...duties];
}

export function exportCoversHtml(school: School, date: string, options: HtmlOptions = {}): string {
  const m = options.messages ?? en;
  const language = options.language ?? 'en';
  const rows = coverRows(school, date, m);
  const day = school.days[dayIndexOf(school, date)]?.name ?? '';
  const week = weekOf(school, date);
  const head = [m.words.period, m.words.class, m.words.subject, m.words.kind, m.words.teacher, m.words.insteadOf, m.words.room, m.words.note];
  const body = rows.length
    ? `<table><thead><tr>${head.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows
        .map((r) => `<tr>${[r.period, r.audience, r.subject, r.kind, r.instead, r.absent, r.room, r.note].map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>`
    : `<p>${escapeHtml(m.words.nothingToday)}</p>`;
  const title = `${m.words.substitutions} ${showDate(date, language)}`;
  return page(title, `<h1>${escapeHtml(title)}</h1><p>${escapeHtml([school.name, day, week ? `${m.words.week} ${week}` : ''].filter(Boolean).join(' · '))}</p>${body}<footer>${m.words.made}</footer>`, language);
}
