import { dayIndexOf } from './dates.js';
import type { Duty, DutyCover, DutyPost, School, Teacher } from './model.js';
import { isAway, lessonsOn } from './substitute.js';
import { workloads } from './workload.js';

/** Days on which a post is needed: the chosen ones, otherwise every day with lessons. */
export function dutyDays(school: School, post: DutyPost): number[] {
  if (post.days) return [...post.days].sort((a, b) => a - b);
  const used = new Set(school.plan.map((p) => p.day));
  return school.days.flatMap((_, d) => (used.has(d) ? [d] : []));
}

type Presence = 'both' | 'next' | 'gap' | 'away';

/** Which periods each teacher teaches, by "teacher#day". A lesson in A or B weeks counts for both. */
function teachingTimes(school: School): Map<string, Set<number>> {
  const lessons = new Map(school.lessons.map((l) => [l.id, l]));
  const out = new Map<string, Set<number>>();
  for (const p of school.plan) {
    const l = lessons.get(p.lessonId);
    for (const t of l?.teacherIds ?? []) {
      const key = `${t}#${p.day}`;
      let set = out.get(key);
      if (!set) out.set(key, (set = new Set()));
      for (let k = 0; k < (l!.blocks[p.block] ?? 1); k++) set.add(p.period + k);
    }
  }
  return out;
}

/** Whether someone is in the building during the break after a period. */
function presence(times: Set<number> | undefined, after: number): Presence {
  if (!times?.size) return 'away';
  const before = times.has(after);
  const next = times.has(after + 1);
  if (before && next) return 'both';
  if (before || next) return 'next';
  const all = [...times];
  return all.some((p) => p < after) && all.some((p) => p > after + 1) ? 'gap' : 'away';
}

const blockedThen = (t: Teacher, day: number, after: number, periods: number): boolean => {
  const around = [after, after + 1].filter((p) => p >= 0 && p < periods);
  return around.every((p) => t.blocked?.some((s) => s[0] === day && s[1] === p));
};

/** The way between two lessons is shortest for someone who has only one of them. */
const COST: Record<Presence, number> = { next: 0, both: 1.5, gap: 1, away: Infinity };

export interface DutyCandidate {
  teacherId: string;
  /** Duties a week they already have. */
  duties: number;
  /** False when they teach neither before nor after the break. */
  near: boolean;
}

/** Everyone who is at school during a break and has no other duty then, best first. */
export function dutyCandidates(school: School, post: DutyPost, day: number): DutyCandidate[] {
  const times = teachingTimes(school);
  const posts = new Map((school.dutyPosts ?? []).map((p) => [p.id, p]));
  const duties = school.duties ?? [];
  return school.teachers
    .filter((t) => !blockedThen(t, day, post.after, school.periods.length) && !duties.some((d) => d.teacherId === t.id && d.day === day && posts.get(d.postId)?.after === post.after))
    .map((t) => ({ t, how: presence(times.get(`${t.id}#${day}`), post.after), duties: duties.filter((d) => d.teacherId === t.id).length }))
    .filter((x) => x.how !== 'away' && x.duties < (x.t.maxDuties ?? Infinity))
    .sort((a, b) => a.duties - b.duties || COST[a.how] - COST[b.how])
    .map((x) => ({ teacherId: x.t.id, duties: x.duties, near: x.how !== 'gap' }));
}

/** Fills the open places. Existing duties stay. The more someone teaches, the more duties they get. */
export function proposeDuties(school: School): Duty[] {
  const posts = school.dutyPosts ?? [];
  const n = school.periods.length;
  const times = teachingTimes(school);
  const teachers = school.teachers;
  const load = new Map(workloads(school).map((w) => [w.teacherId, w.periods]));
  const count = teachers.map(() => 0);
  const perDay = teachers.map(() => new Map<number, number>());
  const index = new Map(teachers.map((t, i) => [t.id, i]));
  const taken = new Set<string>();
  const after = new Map(posts.map((p) => [p.id, p.after]));
  const put = (i: number, day: number, at: number, sign: 1 | -1): void => {
    count[i]! += sign;
    perDay[i]!.set(day, (perDay[i]!.get(day) ?? 0) + sign);
    if (sign > 0) taken.add(`${i}#${day}#${at}`);
    else taken.delete(`${i}#${day}#${at}`);
  };
  const existing = (school.duties ?? []).filter((d) => after.has(d.postId));
  for (const d of existing) put(index.get(d.teacherId)!, d.day, after.get(d.postId)!, 1);

  interface Seat { post: DutyPost; day: number; options: { i: number; cost: number }[]; who: number }
  const seats: Seat[] = [];
  for (const post of posts)
    for (const day of dutyDays(school, post)) {
      const filled = existing.filter((d) => d.postId === post.id && d.day === day).length;
      const options = teachers.flatMap((t, i) => {
        const cost = COST[presence(times.get(`${t.id}#${day}`), post.after)];
        return cost < Infinity && (t.maxDuties ?? 1) > 0 && !blockedThen(t, day, post.after, n) ? [{ i, cost }] : [];
      });
      for (let k = filled; k < (post.people ?? 1); k++) seats.push({ post, day, options, who: -1 });
    }
  const inReach = new Set(seats.flatMap((s) => s.options.map((o) => o.i)));
  const total = [...inReach].reduce((sum, i) => sum + (load.get(teachers[i]!.id) ?? 0), 0);
  const share = teachers.map((t, i) => (inReach.has(i) && total ? ((seats.length + existing.length) * (load.get(t.id) ?? 0)) / total : 0));

  /** What one more duty costs this person: far above the fair share is worst, then two on one day, then the way. */
  const price = (i: number, seat: Seat, cost: number): number => {
    const t = teachers[i]!;
    if (taken.has(`${i}#${seat.day}#${seat.post.after}`) || count[i]! >= (t.maxDuties ?? Infinity)) return Infinity;
    const over = (x: number): number => (x - share[i]!) ** 2;
    return 3 * (over(count[i]! + 1) - over(count[i]!)) + 4 * (perDay[i]!.get(seat.day) ?? 0) + cost;
  };
  const best = (seat: Seat): { i: number; price: number } => {
    let out = { i: -1, price: Infinity };
    for (const o of seat.options) {
      const p = price(o.i, seat, o.cost);
      if (p < out.price) out = { i: o.i, price: p };
    }
    return out;
  };
  /** Makes room for a seat nobody is left for: someone gives up another duty that a third person can take. */
  const makeRoom = (seat: Seat): void => {
    for (const { i } of seat.options)
      for (const other of seats) {
        if (other.who !== i) continue;
        put(i, other.day, other.post.after, -1);
        const possible = price(i, seat, 0) < Infinity;
        if (possible) put(i, seat.day, seat.post.after, 1);
        const third = possible ? best(other) : { i: -1 };
        if (third.i >= 0) {
          seat.who = i;
          other.who = third.i;
          put(third.i, other.day, other.post.after, 1);
          return;
        }
        if (possible) put(i, seat.day, seat.post.after, -1);
        put(i, other.day, other.post.after, 1);
      }
  };
  seats.sort((a, b) => a.options.length - b.options.length);
  // The first round fills, the later ones hand duties over until nobody can do better.
  for (let round = 0, changed = true; changed && round < 30; round++) {
    changed = false;
    for (const seat of seats) {
      const was = seat.who;
      if (was >= 0) put(was, seat.day, seat.post.after, -1);
      const next = best(seat);
      const old = seat.options.find((o) => o.i === was);
      const stay = old && price(was, seat, old.cost) <= next.price + 1e-9;
      seat.who = stay ? was : next.i;
      if (seat.who >= 0) put(seat.who, seat.day, seat.post.after, 1);
      else makeRoom(seat);
      if (seat.who !== was) changed = true;
    }
  }
  return [...existing, ...seats.filter((s) => s.who >= 0).map((s) => ({ postId: s.post.id, day: s.day, teacherId: teachers[s.who]!.id }))];
}

export type DutyProblem =
  | { code: 'open'; postId: string; day: number; missing: number }
  /** Not in the building, for example after the timetable changed. */
  | { code: 'notThere' | 'twice'; postId: string; day: number; teacherId: string }
  | { code: 'tooMany'; teacherId: string; duties: number };

export function dutyProblems(school: School): DutyProblem[] {
  const out: DutyProblem[] = [];
  const times = teachingTimes(school);
  const duties = school.duties ?? [];
  const posts = new Map((school.dutyPosts ?? []).map((p) => [p.id, p]));
  const seen = new Set<string>();
  for (const post of posts.values())
    for (const day of dutyDays(school, post)) {
      const here = duties.filter((d) => d.postId === post.id && d.day === day);
      const missing = (post.people ?? 1) - here.length;
      if (missing > 0) out.push({ code: 'open', postId: post.id, day, missing });
    }
  for (const d of duties) {
    const post = posts.get(d.postId);
    const teacher = school.teachers.find((t) => t.id === d.teacherId);
    if (!post || !teacher) continue;
    const key = `${d.teacherId}#${d.day}#${post.after}`;
    if (seen.has(key)) out.push({ code: 'twice', postId: d.postId, day: d.day, teacherId: d.teacherId });
    seen.add(key);
    if (presence(times.get(`${d.teacherId}#${d.day}`), post.after) === 'away' || blockedThen(teacher, d.day, post.after, school.periods.length))
      out.push({ code: 'notThere', postId: d.postId, day: d.day, teacherId: d.teacherId });
  }
  for (const t of school.teachers) {
    const n = duties.filter((d) => d.teacherId === t.id).length;
    if (t.maxDuties !== undefined && n > t.maxDuties) out.push({ code: 'tooMany', teacherId: t.id, duties: n });
  }
  return out;
}

export interface OpenDuty {
  date: string;
  post: DutyPost;
  absentTeacherId: string;
  cover?: DutyCover;
}

const awayInBreak = (school: School, teacherId: string, date: string, after: number): boolean =>
  [after, after + 1].some((p) => p >= 0 && p < school.periods.length && isAway(school, 'teacher', teacherId, date, p, 1));

/** Duties on a date whose teacher is absent. */
export function openDuties(school: School, date: string): OpenDuty[] {
  const day = dayIndexOf(school, date);
  if (day < 0 || !lessonsOn(school, date).length) return [];
  const posts = new Map((school.dutyPosts ?? []).map((p) => [p.id, p]));
  return (school.duties ?? [])
    .flatMap((d): OpenDuty[] => {
      const post = posts.get(d.postId);
      if (!post || d.day !== day || !awayInBreak(school, d.teacherId, date, post.after)) return [];
      const cover = school.dutyCovers?.find((c) => c.date === date && c.postId === d.postId && c.absentTeacherId === d.teacherId && !awayInBreak(school, c.teacherId, date, post.after));
      return [{ date, post, absentTeacherId: d.teacherId, ...(cover ? { cover } : {}) }];
    })
    .sort((a, b) => a.post.after - b.post.after);
}

/** Who can take over a duty on a date, best first. */
export function rankDutySubstitutes(school: School, open: OpenDuty): DutyCandidate[] {
  const day = dayIndexOf(school, open.date);
  const posts = new Map((school.dutyPosts ?? []).map((p) => [p.id, p]));
  const busy = new Set(
    (school.dutyCovers ?? [])
      .filter((c) => c.date === open.date && c.absentTeacherId !== open.absentTeacherId && posts.get(c.postId)?.after === open.post.after)
      .map((c) => c.teacherId),
  );
  // A weekly limit is about the regular plan, not about helping out once.
  const free: School = { ...school, plan: lessonsOn(school, open.date).map((x) => x.placement), teachers: school.teachers.map(({ maxDuties, ...t }) => (maxDuties === 0 ? { ...t, maxDuties } : t)) };
  return dutyCandidates(free, open.post, day).filter((c) => !busy.has(c.teacherId) && !awayInBreak(school, c.teacherId, open.date, open.post.after));
}

/** Proposes someone for every open duty of a date and returns only the new decisions. */
export function proposeDutyCovers(school: School, date: string): DutyCover[] {
  const working: School = { ...school, dutyCovers: [...(school.dutyCovers ?? [])] };
  const added: DutyCover[] = [];
  for (const open of openDuties(working, date)) {
    if (open.cover) continue;
    const helped = (id: string): number => added.filter((c) => c.teacherId === id).length;
    const best = rankDutySubstitutes(working, open).sort((a, b) => helped(a.teacherId) - helped(b.teacherId))[0];
    if (!best) continue;
    const cover: DutyCover = { date, postId: open.post.id, absentTeacherId: open.absentTeacherId, teacherId: best.teacherId };
    working.dutyCovers!.push(cover);
    added.push(cover);
  }
  return added;
}
