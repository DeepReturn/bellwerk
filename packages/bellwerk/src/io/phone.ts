import { addDays, fromUtc, mondayOf, weekdayOf } from '../dates.js';
import { openDuties } from '../duties.js';
import { en, type Messages } from '../locales/en.js';
import type { CoverKind, School, SchoolClass, Week } from '../model.js';
import { isAway, lessonsOn, openLessons } from '../substitute.js';
import { breakName } from './duties.js';
import { escapeHtml, safeColor } from './html.js';
import { PHONE_SCRIPT, PHONE_STYLE } from './phone-view.js';

export interface PhoneOptions {
  messages?: Messages;
  language?: string;
  /** Also lets teachers look up their own timetable. Default true. */
  teachers?: boolean;
  /** Time of publishing. Changes are included from the Monday before it. */
  now?: Date;
  /** For how many days after `now` changes are included. Default 28. */
  days?: number;
}

export type PhoneChangeKind = CoverKind | 'open' | 'classAway';

/** What is different about one lesson on one date. */
export interface PhoneChange {
  /** Index into `lessons`. */
  lesson: number;
  kinds: PhoneChangeKind[];
  /** Who teaches on that date. Indexes into `teachers`. */
  teachers: number[];
  /** Index into `rooms`. */
  room?: number;
  /** Classes that are not there. Indexes into `classes`. */
  away?: number[];
  note?: string;
}

/**
 * All that a published page contains. It refers to people by position, and leaves out
 * everything that is not in a timetable, such as the reason of an absence or an address.
 */
export interface PhoneData {
  school: string;
  /** When the page was made, in milliseconds. */
  made: number;
  /** Changes are complete for these dates, both included. */
  from: string;
  to: string;
  termStart?: string;
  termEnd?: string;
  /** Days without school. */
  holidays: { name: string; from: string; to: string }[];
  /** A Monday of an A week. */
  weekA?: string;
  weekdays: (number | undefined)[];
  periods: { name: string; start?: string; end?: string }[];
  classes: { name: string; groups: string[] }[];
  teachers: string[];
  rooms: { name: string; short: string }[];
  /** Whether teachers can be looked up. */
  teacherPages: boolean;
  lessons: {
    day: number;
    period: number;
    length: number;
    subject: string;
    short: string;
    color?: string;
    week?: Week;
    /** Class and group, by index. No group means the whole class. */
    audience: [classIndex: number, groupIndex?: number][];
    teachers: number[];
    room?: number;
  }[];
  duties: { day: number; after: number; time: string; place: string; teacher: number }[];
  changes: Record<string, PhoneChange[]>;
  /** Duties that someone else does. No teacher means it is still open. */
  dutyChanges: Record<string, { duty: number; teacher?: number }[]>;
}

/** People are remembered by name, so two with the same name need a difference. */
const distinct = (names: string[]): string[] => names.map((n, i) => { const before = names.slice(0, i).filter((x) => x === n).length; return before ? `${n} (${before + 1})` : n; });

/** Two divisions may both have a group "1". Then the division belongs to the name. */
const groupNames = (c: SchoolClass): string[] => {
  const groups = c.groups ?? [];
  return distinct(groups.map((g) => (g.division && groups.some((x) => x !== g && x.name === g.name) ? `${g.name} (${g.division})` : g.name)));
};

/** The page shows dates, so at least one day has to belong to a weekday. */
export const canPublish = (school: School): boolean => school.days.some((d) => d.weekday);

const localDate = (d: Date): string => fromUtc(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));

export function phoneData(school: School, options: PhoneOptions = {}): PhoneData {
  if (!canPublish(school)) throw new Error('The days of this school have no weekdays, which a page with dates needs');
  const now = options.now ?? new Date();
  const teacherPages = options.teachers ?? true;
  const from = mondayOf(localDate(now));
  const to = addDays(localDate(now), options.days ?? 28);

  // Only teachers who appear somewhere get a place in the list.
  const teachers: string[] = [];
  const seats = new Map<string, number>();
  const teacherNames = new Map(distinct(school.teachers.map((t) => t.name)).map((n, i) => [school.teachers[i]!.id, n]));
  const seat = (id: string): number => {
    let i = seats.get(id);
    if (i === undefined) {
      i = teachers.push(teacherNames.get(id) ?? '') - 1;
      seats.set(id, i);
    }
    return i;
  };
  const classNames = distinct(school.classes.map((c) => c.name));
  const classIndex = new Map(school.classes.map((c, i) => [c.id, i]));
  const roomIndex = new Map(school.rooms.map((r, i) => [r.id, i]));
  const inRoom = (id: string | undefined): { room?: number } => {
    const room = id === undefined ? undefined : roomIndex.get(id);
    return room === undefined ? {} : { room };
  };

  const lessonById = new Map(school.lessons.map((l) => [l.id, l]));
  const lessonIndex = new Map<string, number>();
  const lessons: PhoneData['lessons'] = [];
  for (const p of school.plan) {
    const l = lessonById.get(p.lessonId);
    // Without teachers' pages nobody could see a lesson that has no class, so it must not be in the file either.
    if (!l || (!teacherPages && !l.audience.length)) continue;
    const subject = school.subjects.find((s) => s.id === l.subjectId);
    lessonIndex.set(`${l.id}#${p.block}`, lessons.length);
    lessons.push({
      day: p.day,
      period: p.period,
      length: l.blocks[p.block] ?? 1,
      subject: subject?.name ?? '',
      short: subject?.short ?? subject?.name ?? '',
      ...(safeColor(subject?.color) ? { color: subject!.color! } : {}),
      ...(l.week ? { week: l.week } : {}),
      audience: l.audience.flatMap((a): [number, number?][] => {
        const c = classIndex.get(a.classId);
        if (c === undefined) return [];
        const g = a.groupId ? (school.classes[c]!.groups ?? []).findIndex((x) => x.id === a.groupId) : -1;
        return [g < 0 ? [c] : [c, g]];
      }),
      teachers: l.teacherIds.map(seat),
      ...inRoom(p.roomId),
    });
  }

  const dutyIndex = new Map<string, number>();
  const duties: PhoneData['duties'] = [];
  for (const d of teacherPages ? (school.duties ?? []) : []) {
    const post = school.dutyPosts?.find((p) => p.id === d.postId);
    if (!post) continue;
    dutyIndex.set(`${d.postId}#${d.day}#${d.teacherId}`, duties.length);
    duties.push({ day: d.day, after: post.after, time: breakName(school, post.after, options.messages), place: post.name, teacher: seat(d.teacherId) });
  }

  const changes: PhoneData['changes'] = {};
  const dutyChanges: PhoneData['dutyChanges'] = {};
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const open = new Map(openLessons(school, date).map((o) => [`${o.lesson.id}#${o.placement.block}`, o]));
    const today: PhoneChange[] = [];
    for (const { lesson, placement, length } of lessonsOn(school, date)) {
      const key = `${lesson.id}#${placement.block}`;
      const here = (kind: 'teacher' | 'class', id: string): boolean => !isAway(school, kind, id, date, placement.period, length);
      const away = [...new Set(lesson.audience.map((a) => a.classId))].filter((c) => !here('class', c)).flatMap((c) => classIndex.get(c) ?? []);
      const index = lessonIndex.get(key);
      const o = open.get(key);
      if (index === undefined || (!o && !away.length)) continue;
      const covers = o?.covers ?? [];
      const has = (kind: CoverKind): boolean => covers.some((c) => c.kind === kind);
      const room = covers.find((c) => c.roomId)?.roomId ?? placement.roomId;
      const kinds: PhoneChangeKind[] = has('cancel')
        ? ['cancel']
        : [
            ...(['selfStudy', 'substitute'] as const).filter(has),
            ...(room !== placement.roomId ? (['room'] as const) : []),
            ...(o && !o.solved ? (['open'] as const) : []),
          ];
      const note = covers.map((c) => c.note).filter(Boolean).join(', ');
      if (!kinds.length && !away.length && !note) continue;
      today.push({
        lesson: index,
        kinds: kinds.length || !away.length ? kinds : ['classAway'],
        // A colleague from the same lesson may step in, and is still one person.
        teachers: [...new Set(lesson.teacherIds.map((t) => covers.find((c) => c.kind === 'substitute' && c.absentTeacherId === t)?.teacherId ?? t))]
          .filter((t) => here('teacher', t))
          .map(seat),
        ...inRoom(room),
        ...(away.length ? { away } : {}),
        ...(note ? { note } : {}),
      });
    }
    if (today.length) changes[date] = today;
    const handed = (teacherPages ? openDuties(school, date) : []).flatMap((o) => {
      const duty = dutyIndex.get(`${o.post.id}#${weekdayIndex(school, date)}#${o.absentTeacherId}`);
      return duty === undefined ? [] : [{ duty, ...(o.cover ? { teacher: seat(o.cover.teacherId) } : {}) }];
    });
    if (handed.length) dutyChanges[date] = handed;
  }

  return {
    school: school.name,
    made: now.getTime(),
    from,
    to,
    ...(school.termStart ? { termStart: school.termStart } : {}),
    ...(school.termEnd ? { termEnd: school.termEnd } : {}),
    holidays: (school.holidays ?? []).map((h) => ({ name: h.name, from: h.from, to: h.to })),
    ...(school.weekAStart ? { weekA: mondayOf(school.weekAStart) } : {}),
    weekdays: school.days.map((d) => d.weekday),
    periods: school.periods.map((p) => ({ name: p.name, ...(p.start ? { start: p.start } : {}), ...(p.end ? { end: p.end } : {}) })),
    classes: school.classes.map((c, i) => ({ name: classNames[i]!, groups: groupNames(c) })),
    teachers,
    rooms: school.rooms.map((r) => ({ name: r.name, short: r.short ?? r.name })),
    teacherPages,
    lessons,
    duties,
    changes,
    dutyChanges,
  };
}

const weekdayIndex = (school: School, date: string): number => school.days.findIndex((d) => d.weekday === weekdayOf(date));

/**
 * One page for phones on which students, parents and teachers find their own week and the
 * changes of each day. It is a single file without a server. The school decides where to put it.
 */
export function exportPhoneHtml(school: School, options: PhoneOptions = {}): string {
  const m = options.messages ?? en;
  const language = options.language ?? 'en';
  const texts = { ...m.phone, ...m.covers, open: m.words.open, duties: m.words.duties, week: m.words.week, day: m.words.day, timetable: m.words.timetable, classes: m.words.classes, teachers: m.words.teachers, made: m.words.made };
  // "<" is the only character that could end the script element early.
  const json = JSON.stringify({ data: phoneData(school, { ...options, messages: m }), texts, language }).replace(/</g, '\\u003c');
  // The page may only ask its own address whether there is a newer version. Nothing else can be loaded or sent.
  const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'";
  return `<!doctype html>
<html lang="${escapeHtml(language)}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="theme-color" content="#123c46"><title>${escapeHtml(`${m.words.timetable} ${school.name}`)}</title><style>${PHONE_STYLE}</style></head><body>
<div id="app"><noscript>JavaScript</noscript></div>
<script type="application/json" id="data">${json}</script>
<script>${PHONE_SCRIPT}</script>
</body></html>
`;
}
