import { dayIndexOf, fromUtc, toUtc, weekOf } from './dates.js';
import { byId, roomsFor, type Absence, type Cover, type Lesson, type Placement, type School } from './model.js';

/** A lesson that can't take place as planned on a date. */
export interface OpenLesson {
  date: string;
  lesson: Lesson;
  placement: Placement;
  length: number;
  absentTeacherIds: string[];
  roomMissing: boolean;
  /** What was decided so far. */
  covers: Cover[];
  /** True when nothing is left to decide. */
  solved: boolean;
}

export type Reason =
  | 'sameLesson' // already teaches this lesson together with the absent teacher
  | 'released' // is free because their own class is away
  | 'knowsClass'
  | 'knowsSubject'
  | 'atSchool' // has lessons before and after
  | 'nextToLesson' // has a lesson right before or right after
  | 'dayOff' // would have to come in only for this
  | 'manyCovers' // did more substitutions than others lately
  | 'longDay';

export interface Candidate {
  teacherId: string;
  score: number;
  reasons: Reason[];
  /** Substitutions in the last 28 days, this date included. */
  recentCovers: number;
}

const covers = (a: Absence, date: string, period: number, length: number): boolean =>
  a.from <= date && date <= a.to && (date > a.from || (a.firstPeriod ?? 0) < period + length) && (date < a.to || period <= (a.lastPeriod ?? Infinity));

export const isAway = (school: School, kind: Absence['kind'], id: string, date: string, period: number, length: number): boolean =>
  (school.absences ?? []).some((a) => a.kind === kind && a.refId === id && covers(a, date, period, length));

/** Everything the week plan has on a date. A and B weeks are taken into account. */
export function lessonsOn(school: School, date: string): { lesson: Lesson; placement: Placement; length: number }[] {
  const day = dayIndexOf(school, date);
  if (day < 0) return [];
  if (school.termStart && date < school.termStart) return [];
  if (school.termEnd && date > school.termEnd) return [];
  const week = weekOf(school, date);
  const lessons = byId(school.lessons);
  return school.plan
    .filter((p) => p.day === day)
    .flatMap((placement) => {
      const lesson = lessons.get(placement.lessonId);
      if (!lesson || (lesson.week && week && lesson.week !== week)) return [];
      return [{ lesson, placement, length: lesson.blocks[placement.block] ?? 1 }];
    })
    .sort((a, b) => a.placement.period - b.placement.period);
}

const classesAway = (school: School, lesson: Lesson, date: string, period: number, length: number): boolean =>
  lesson.audience.length > 0 && lesson.audience.every((a) => isAway(school, 'class', a.classId, date, period, length));

/** True when the substitute or the other room of a decision is not available either, for example because the substitute fell ill. */
export function isVoid(school: School, c: Cover): boolean {
  const lesson = school.lessons.find((l) => l.id === c.lessonId);
  const placement = school.plan.find((p) => p.lessonId === c.lessonId && p.block === c.block);
  if (!lesson || !placement) return false;
  const away = (kind: Absence['kind'], id: string | undefined): boolean => !!id && isAway(school, kind, id, c.date, placement.period, lesson.blocks[c.block] ?? 1);
  return away('teacher', c.teacherId) || away('room', c.roomId);
}

/** The decisions for a lesson on a date that still hold. */
export const coversOf = (school: School, date: string, lessonId: string, block: number): Cover[] =>
  (school.covers ?? []).filter((c) => c.date === date && c.lessonId === lessonId && c.block === block && !isVoid(school, c));

/** Lessons on a date that need a decision, or already have one. */
export function openLessons(school: School, date: string): OpenLesson[] {
  const out: OpenLesson[] = [];
  for (const { lesson, placement, length } of lessonsOn(school, date)) {
    // Nobody needs a substitute for a class on a trip.
    if (classesAway(school, lesson, date, placement.period, length)) continue;
    const absentTeacherIds = lesson.teacherIds.filter((t) => isAway(school, 'teacher', t, date, placement.period, length));
    const roomMissing = !!placement.roomId && isAway(school, 'room', placement.roomId, date, placement.period, length);
    const own = coversOf(school, date, lesson.id, placement.block);
    if (!absentTeacherIds.length && !roomMissing && !own.length) continue;
    const over = own.some((c) => c.kind === 'cancel');
    const alone = own.some((c) => c.kind === 'selfStudy');
    const teacherDone = absentTeacherIds.every((t) => own.some((c) => c.kind === 'substitute' && c.absentTeacherId === t && c.teacherId));
    const roomDone = !roomMissing || own.some((c) => c.roomId && c.roomId !== placement.roomId);
    out.push({ date, lesson, placement, length, absentTeacherIds, roomMissing, covers: own, solved: over || ((alone || teacherDone) && roomDone) });
  }
  return out;
}

/** Which periods a teacher really is busy on a date, after absences and earlier decisions. */
function busyPeriods(school: School, teacherId: string, date: string): { busy: Set<number>; released: Set<number>; planned: Set<number> } {
  const busy = new Set<number>();
  const released = new Set<number>();
  const planned = new Set<number>();
  for (const { lesson, placement, length } of lessonsOn(school, date)) {
    const mine = lesson.teacherIds.includes(teacherId);
    const own = coversOf(school, date, lesson.id, placement.block);
    const helps = own.some((c) => c.kind === 'substitute' && c.teacherId === teacherId);
    if (!mine && !helps) continue;
    const off = classesAway(school, lesson, date, placement.period, length) || own.some((c) => c.kind === 'cancel');
    for (let p = placement.period; p < placement.period + length; p++) {
      if (mine) planned.add(p);
      if (off) released.add(p);
      else busy.add(p);
    }
  }
  for (const p of busy) released.delete(p);
  return { busy, released, planned };
}

export function recentCovers(school: School, teacherId: string, date: string): number {
  const from = fromUtc(toUtc(date) - 27 * 86_400_000);
  return (school.covers ?? []).filter((c) => c.kind === 'substitute' && c.teacherId === teacherId && c.date >= from && c.date <= date).length;
}

/** Everyone who could take a lesson, best first. Absent, blocked and busy teachers are left out. */
export function rankSubstitutes(school: School, open: Pick<OpenLesson, 'date' | 'lesson' | 'placement' | 'length'>): Candidate[] {
  const { date, lesson, placement, length } = open;
  const classIds = new Set(lesson.audience.map((a) => a.classId));
  const counts = school.teachers.map((t) => recentCovers(school, t.id, date));
  const average = counts.reduce((a, b) => a + b, 0) / Math.max(1, counts.length);
  const out: Candidate[] = [];

  school.teachers.forEach((t, i) => {
    const periods = Array.from({ length }, (_, k) => placement.period + k);
    if (isAway(school, 'teacher', t.id, date, placement.period, length)) return;
    if (t.blocked?.some(([d, p]) => d === placement.day && periods.includes(p))) return;
    const inLesson = lesson.teacherIds.includes(t.id);
    const { busy, released, planned } = busyPeriods(school, t.id, date);
    if (!inLesson && periods.some((p) => busy.has(p))) return;

    let score = 0;
    const reasons: Reason[] = [];
    const add = (reason: Reason, points: number): void => {
      reasons.push(reason);
      score += points;
    };
    if (inLesson) add('sameLesson', 60);
    if (!inLesson && periods.every((p) => released.has(p))) add('released', 35);
    const teaches = school.lessons.filter((l) => l.teacherIds.includes(t.id));
    if (teaches.some((l) => l.audience.some((a) => classIds.has(a.classId)))) add('knowsClass', 20);
    if (t.subjectIds?.includes(lesson.subjectId) || teaches.some((l) => l.subjectId === lesson.subjectId)) add('knowsSubject', 25);
    if (planned.size === 0) add('dayOff', -40);
    else {
      const before = [...planned].some((p) => p < placement.period);
      const after = [...planned].some((p) => p >= placement.period + length);
      if (before && after) add('atSchool', 20);
      else if (planned.has(placement.period - 1) || planned.has(placement.period + length)) add('nextToLesson', 12);
    }
    if (busy.size + length > 7) add('longDay', -15);
    const extra = counts[i]! - average;
    score -= extra * 6;
    if (extra >= 1.5) reasons.push('manyCovers');
    out.push({ teacherId: t.id, score: Math.round(score * 10) / 10, reasons, recentCovers: counts[i]! });
  });
  return out.sort((a, b) => b.score - a.score || a.recentCovers - b.recentCovers || (a.teacherId < b.teacherId ? -1 : 1));
}

/** Rooms that are free for a lesson on a date, those it normally accepts first. */
export function freeRooms(school: School, open: Pick<OpenLesson, 'date' | 'lesson' | 'placement' | 'length'>): string[] {
  const { date, lesson, placement, length } = open;
  const taken = new Set<string>();
  for (const other of lessonsOn(school, date)) {
    if (other.lesson.id === lesson.id && other.placement.block === placement.block) continue;
    if (other.placement.period >= placement.period + length || other.placement.period + other.length <= placement.period) continue;
    if (classesAway(school, other.lesson, date, other.placement.period, other.length)) continue;
    const own = coversOf(school, date, other.lesson.id, other.placement.block);
    if (own.some((c) => c.kind === 'cancel')) continue;
    const room = own.find((c) => c.roomId)?.roomId ?? other.placement.roomId;
    if (room) taken.add(room);
  }
  const usual = new Set(roomsFor(lesson, placement.block));
  const size = lesson.audience.reduce((n, a) => n + (a.groupId ? 0 : (school.classes.find((c) => c.id === a.classId)?.size ?? 0)), 0);
  return school.rooms
    .filter((r) => !taken.has(r.id) && !isAway(school, 'room', r.id, date, placement.period, length))
    .filter((r) => !r.blocked?.some(([d, p]) => d === placement.day && p >= placement.period && p < placement.period + length))
    .filter((r) => r.capacity === undefined || r.capacity >= size)
    .sort((a, b) => Number(usual.has(b.id)) - Number(usual.has(a.id)) || (a.capacity ?? 0) - (b.capacity ?? 0))
    .map((r) => r.id);
}

/**
 * Proposes a full set of substitutions for a date and returns only the new
 * decisions. Lessons with few candidates go first, so that the one person who
 * can take them isn't used up elsewhere. Then it tries swaps between pairs.
 */
export function proposeCovers(school: School, date: string): Cover[] {
  const working: School = { ...school, covers: [...(school.covers ?? [])] };
  const added: Cover[] = [];
  type Need = { open: OpenLesson; absent: string };
  const needs: Need[] = openLessons(working, date)
    .filter((o) => !o.solved && !o.covers.some((c) => c.kind === 'selfStudy'))
    .flatMap((open) =>
      open.absentTeacherIds
        .filter((t) => !open.covers.some((c) => c.kind === 'substitute' && c.absentTeacherId === t))
        .map((absent) => ({ open, absent })),
    );
  const options = new Map(needs.map((n) => [n, rankSubstitutes(working, n.open).length]));
  needs.sort((a, b) => options.get(a)! - options.get(b)! || a.open.placement.period - b.open.placement.period);

  const coverFor = (n: Need, teacherId: string): Cover => ({
    date,
    lessonId: n.open.lesson.id,
    block: n.open.placement.block,
    kind: 'substitute',
    absentTeacherId: n.absent,
    teacherId,
  });
  const chosen = new Map<Need, Cover>();
  const put = (n: Need, c: Cover | undefined): void => {
    const old = chosen.get(n);
    if (old) working.covers!.splice(working.covers!.indexOf(old), 1);
    chosen.delete(n);
    if (c) {
      working.covers!.push(c);
      chosen.set(n, c);
    }
  };
  for (const n of needs) {
    const best = rankSubstitutes(working, n.open)[0];
    if (best) put(n, coverFor(n, best.teacherId));
  }
  // A lesson without a substitute may still get one if someone else can step in for that person.
  for (const n of needs) {
    if (chosen.has(n)) continue;
    for (const other of needs) {
      const current = chosen.get(other);
      if (!current) continue;
      put(other, undefined);
      const forThis = rankSubstitutes(working, n.open).find((c) => c.teacherId === current.teacherId);
      if (forThis) {
        put(n, coverFor(n, forThis.teacherId));
        const instead = rankSubstitutes(working, other.open)[0];
        if (instead) {
          put(other, coverFor(other, instead.teacherId));
          break;
        }
        put(n, undefined);
      }
      put(other, current);
    }
  }
  added.push(...chosen.values());

  for (const open of openLessons(working, date)) {
    if (!open.roomMissing || open.covers.some((c) => c.roomId || c.kind === 'cancel')) continue;
    const room = freeRooms(working, open)[0];
    if (!room) continue;
    const cover: Cover = { date, lessonId: open.lesson.id, block: open.placement.block, kind: 'room', roomId: room };
    working.covers!.push(cover);
    added.push(cover);
  }
  return added;
}
