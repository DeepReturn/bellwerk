import { toUtc } from './dates.js';
import type { School } from './model.js';
import { en, type Messages } from './locales/en.js';
import { fillIn } from './locales/index.js';

export class SchoolFormatError extends Error {
  constructor(public readonly problems: string[], header: string = en.file.header) {
    super(`${header}\n- ${problems.slice(0, 20).join('\n- ')}`);
    this.name = 'SchoolFormatError';
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Far more than any real school week, yet few enough to draw on a page. */
export const MAX_DAYS = 50;
export const MAX_PERIODS = 200;

/** Every field that is shown or printed as text. The ones marked with ! have to be there. */
const TEXTS = {
  days: ['name!'],
  periods: ['name!', 'start', 'end'],
  subjects: ['name', 'short', 'color'],
  teachers: ['name!', 'short', 'email'],
  classes: ['name!', 'short', 'homeRoomId'],
  rooms: ['name!', 'short'],
  lessons: ['note'],
  absences: ['reason'],
  covers: ['note'],
  holidays: ['name!'],
} as const;

/** Only real days: 31 February has the right shape but is none. */
const isDate = (d: unknown): boolean => {
  try {
    return Number.isFinite(toUtc(d as string));
  } catch {
    return false;
  }
};

/** Lists everything structurally wrong with a parsed document. Empty means it is safe to use. */
export function schoolProblems(data: unknown, m: Messages = en): string[] {
  const out: string[] = [];
  const f = m.file;
  if (!isObj(data)) return [f.notObject];
  if (data.format !== 'bellwerk') return [f.notFormat];
  if (data.version !== 1) return [fillIn(f.version, { version: String(data.version) })];
  if (typeof data.name !== 'string') out.push(f.noName);
  const lists = ['days', 'periods', 'subjects', 'teachers', 'classes', 'rooms', 'lessons', 'rules', 'plan'] as const;
  for (const key of lists) {
    const list = data[key];
    if (!Array.isArray(list)) out.push(fillIn(f.notList, { key }));
    else if (list.some((x) => !isObj(x))) out.push(fillIn(f.notObjects, { key }));
  }
  for (const key of ['absences', 'covers', 'dutyPosts', 'duties', 'dutyCovers', 'holidays']) {
    const list = data[key];
    if (list !== undefined && (!Array.isArray(list) || list.some((x) => !isObj(x)))) out.push(fillIn(f.notObjectList, { key }));
  }
  if (out.length) return out;

  const s = data as unknown as School;
  const nDays = s.days.length;
  const nPeriods = s.periods.length;
  if (!nDays) out.push(f.noDays);
  if (!nPeriods) out.push(f.noPeriods);
  if (s.days.some((d) => d.weekday !== undefined && !(Number.isInteger(d.weekday) && d.weekday >= 1 && d.weekday <= 7))) out.push(f.badWeekday);
  if (nDays > MAX_DAYS) out.push(fillIn(f.tooManyDays, { max: MAX_DAYS }));
  if (nPeriods > MAX_PERIODS) out.push(fillIn(f.tooManyPeriods, { max: MAX_PERIODS }));
  for (const key of ['weekAStart', 'termStart', 'termEnd'] as const)
    if (s[key] !== undefined && !isDate(s[key])) out.push(fillIn(f.notDate, { key }));
  for (const [key, fields] of Object.entries(TEXTS) as [keyof typeof TEXTS, readonly string[]][])
    (s[key] ?? []).forEach((item, i) => {
      for (const field of fields) {
        const value = (item as unknown as Record<string, unknown>)[field.replace('!', '')];
        if (typeof value !== 'string' && (value !== undefined || field.endsWith('!'))) out.push(fillIn(f.needsText, { n: i + 1, key, field: field.replace('!', '') }));
      }
    });

  const ids = (key: 'subjects' | 'teachers' | 'classes' | 'rooms' | 'lessons' | 'rules'): Set<string> => {
    const seen = new Set<string>();
    for (const item of s[key] as { id: string }[]) {
      if (typeof item.id !== 'string' || !item.id) out.push(fillIn(f.noId, { key }));
      else if (seen.has(item.id)) out.push(fillIn(f.idTwice, { key, id: item.id }));
      else seen.add(item.id);
    }
    return seen;
  };
  const subjects = ids('subjects');
  const teachers = ids('teachers');
  const classes = ids('classes');
  const rooms = ids('rooms');
  const lessons = ids('lessons');
  ids('rules');

  const slotOk = (slot: unknown): boolean =>
    Array.isArray(slot) && slot.length === 2 && Number.isInteger(slot[0]) && Number.isInteger(slot[1]) &&
    slot[0] >= 0 && slot[0] < nDays && slot[1] >= 0 && slot[1] < nPeriods;
  for (const key of ['teachers', 'classes', 'rooms'] as const) {
    for (const item of s[key]) {
      if (item.blocked !== undefined && (!Array.isArray(item.blocked) || !item.blocked.every(slotOk)))
        out.push(fillIn(f.blockedOutside, { id: String(item.id), key }));
    }
  }
  const groups = new Map<string, Set<string>>();
  for (const c of s.classes) {
    if (c.groups !== undefined && (!Array.isArray(c.groups) || c.groups.some((g) => !isObj(g) || typeof g.id !== 'string' || (g.name !== undefined && typeof g.name !== 'string')))) {
      out.push(fillIn(f.brokenGroups, { id: String(c.id) }));
      continue;
    }
    for (const g of c.groups ?? []) if (g.blocked !== undefined && (!Array.isArray(g.blocked) || !g.blocked.every(slotOk))) out.push(fillIn(f.groupBlockedOutside, { group: String(g.id), id: String(c.id) }));
    groups.set(c.id, new Set(c.groups?.map((g) => g.id)));
  }
  const blocks = new Map<string, number[]>();
  for (const l of s.lessons) {
    if (!subjects.has(l.subjectId)) out.push(fillIn(f.unknownSubject, { lesson: l.id, id: l.subjectId }));
    if (!Array.isArray(l.teacherIds)) out.push(fillIn(f.lessonNoTeachers, { lesson: String(l.id) }));
    else for (const t of l.teacherIds) if (!teachers.has(t)) out.push(fillIn(f.unknownTeacher, { lesson: l.id, id: t }));
    if (!Array.isArray(l.audience)) out.push(fillIn(f.lessonNoClasses, { lesson: String(l.id) }));
    else
      for (const a of l.audience) {
        if (!isObj(a) || !classes.has(a.classId)) out.push(fillIn(f.unknownClass, { lesson: l.id, id: String(a?.classId) }));
        else if (a.groupId !== undefined && !groups.get(a.classId)?.has(a.groupId))
          out.push(fillIn(f.unknownGroup, { lesson: String(l.id), group: String(a.groupId), id: String(a.classId) }));
      }
    if (l.roomIds !== undefined && !Array.isArray(l.roomIds)) out.push(fillIn(f.lessonBrokenRooms, { lesson: String(l.id) }));
    else for (const r of l.roomIds ?? []) if (!rooms.has(r)) out.push(fillIn(f.unknownRoom, { lesson: l.id, id: r }));
    for (const r of Object.values(l.blockRoomIds ?? {}).flat()) if (!rooms.has(r)) out.push(fillIn(f.unknownRoom, { lesson: l.id, id: r }));
    if (!Array.isArray(l.blocks) || !l.blocks.every((b) => Number.isInteger(b) && b > 0)) out.push(fillIn(f.lessonBrokenBlocks, { lesson: String(l.id) }));
    else blocks.set(l.id, l.blocks);
    if (l.week !== undefined && l.week !== 'A' && l.week !== 'B') out.push(fillIn(f.unknownWeek, { lesson: String(l.id), week: String(l.week) }));
  }
  const placed = new Set<string>();
  for (const p of s.plan) {
    const len = blocks.get(p.lessonId)?.[p.block];
    const key = `${p.lessonId}#${p.block}`;
    if (!lessons.has(p.lessonId) || len === undefined) out.push(fillIn(f.planUnknown, { block: key }));
    else if (!slotOk([p.day, p.period]) || p.period + len > nPeriods) out.push(fillIn(f.planOutside, { block: key }));
    if (placed.has(key)) out.push(fillIn(f.planTwice, { block: key }));
    placed.add(key);
    if (p.roomId !== undefined && !rooms.has(p.roomId)) out.push(fillIn(f.planUnknownRoom, { id: String(p.roomId) }));
  }
  for (const r of s.rules) {
    if (typeof r.type !== 'string') out.push(fillIn(f.ruleNoType, { id: String(r.id) }));
    for (const key of ['teacherIds', 'classIds', 'lessonIds', 'subjectIds', 'blocks'] as const)
      if (r.on?.[key] !== undefined && !Array.isArray(r.on[key])) out.push(fillIn(f.ruleBroken, { id: String(r.id), key }));
    const only = isObj(r.on) ? r.on.blocksOf : undefined;
    if (only !== undefined && (!isObj(only) || !Object.values(only).every((b) => Array.isArray(b) && b.every((n) => Number.isInteger(n)))))
      out.push(fillIn(f.ruleBroken, { id: String(r.id), key: 'blocksOf' }));
  }
  for (const a of s.absences ?? []) {
    if (!['teacher', 'class', 'room'].includes(a.kind)) out.push(fillIn(f.absenceKind, { id: String(a.id) }));
    if (!isDate(a.from) || !isDate(a.to)) out.push(fillIn(f.absenceDate, { id: String(a.id) }));
  }
  for (const c of s.covers ?? []) {
    if (!isDate(c.date)) out.push(f.coverDate);
    if (!lessons.has(c.lessonId)) out.push(fillIn(f.coverUnknownLesson, { id: String(c.lessonId) }));
    if (c.teacherId !== undefined && !teachers.has(c.teacherId)) out.push(fillIn(f.coverUnknownTeacher, { id: String(c.teacherId) }));
  }
  for (const h of s.holidays ?? []) if (!isDate(h.from) || !isDate(h.to)) out.push(fillIn(f.holidayDate, { name: String(h.name) }));
  const posts = new Set<string>();
  for (const p of s.dutyPosts ?? []) {
    if (typeof p.id !== 'string' || posts.has(p.id)) out.push(fillIn(f.postNoId, { id: String(p.id) }));
    posts.add(p.id);
    if (typeof p.name !== 'string') out.push(fillIn(f.postNoName, { id: String(p.id) }));
    if (!Number.isInteger(p.after) || p.after < -1 || p.after >= nPeriods) out.push(fillIn(f.postOutside, { id: String(p.id) }));
    if (p.days !== undefined && (!Array.isArray(p.days) || !p.days.every((d) => slotOk([d, 0])))) out.push(fillIn(f.postDay, { id: String(p.id) }));
    if (p.people !== undefined && (!Number.isInteger(p.people) || p.people < 1 || p.people > 50)) out.push(fillIn(f.postPeople, { id: String(p.id) }));
  }
  for (const d of s.duties ?? []) if (!posts.has(d.postId) || !teachers.has(d.teacherId) || !slotOk([d.day, 0])) out.push(f.dutyUnknown);
  for (const d of s.dutyCovers ?? []) if (!posts.has(d.postId) || !teachers.has(d.teacherId) || !teachers.has(d.absentTeacherId) || !isDate(d.date)) out.push(f.dutyCoverUnknown);
  return out;
}

/** Parses a saved school. Throws SchoolFormatError with every problem found. */
export function parseSchool(json: string, m: Messages = en): School {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new SchoolFormatError([m.file.notJson], m.file.header);
  }
  const problems = schoolProblems(data, m);
  if (problems.length) throw new SchoolFormatError(problems, m.file.header);
  return data as School;
}

export const stringifySchool = (school: School): string => JSON.stringify(school, null, 2) + '\n';
