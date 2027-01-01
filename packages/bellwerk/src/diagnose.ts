import { crowdedTimes, dayEnds, differentDays, possibleStarts, requiredRules, weekLimit } from './bounds.js';
import { compile, type Compiled } from './compile.js';
import { targetBlocks, type School } from './model.js';
import { getRule, resolveParams, targetLessons } from './rules/index.js';

/**
 * Finds out, before any planning, why a timetable can't work. Each finding is
 * a proof, not a guess: the numbers in it can't be made to fit.
 */
export type Finding =
  /** One lesson block has no possible start at all. */
  | { code: 'noStart'; lessonId: string; block: number }
  /** A teacher or class has more lessons than free periods. */
  | { code: 'overloaded'; kind: 'teacher' | 'class'; id: string; groupIds?: string[]; needed: number; available: number }
  /** Two people share more lessons than they have common free periods. */
  | { code: 'pairOverloaded'; ids: [string, string]; needed: number; available: number }
  /** A set of rooms can't hold all the lessons that need one of them. */
  | { code: 'roomsOverloaded'; roomIds: string[]; needed: number; available: number }
  /** More blocks than days, although they may not share a day. */
  | { code: 'notEnoughDays'; lessonId: string; needed: number; available: number }
  /** A daily limit times the working days is less than the lessons. */
  | { code: 'dailyLimit'; kind: 'teacher' | 'class'; id: string; ruleId: string; needed: number; available: number }
  /** Lessons that must run in parallel share a teacher or students. */
  | { code: 'parallelClash'; lessonIds: string[]; id: string }
  /** Required rules about times, order and locked lessons leave no start for one of these lessons. */
  | { code: 'noTime'; lessonIds: string[] }
  /** Lessons of one person that only have a few possible times, and too few of them. */
  | { code: 'timesOverloaded'; kind: 'teacher' | 'class'; id: string; lessonIds: string[]; needed: number; available: number }
  /** All rules about a person's week together leave too little space. */
  | { code: 'weekOverloaded'; kind: 'teacher' | 'class'; id: string; ruleIds: string[]; needed: number; available: number }
  /** The lessons can't be shared out so that each day has enough of them. */
  | { code: 'weekMinimum'; kind: 'teacher' | 'class'; id: string; ruleIds: string[]; needed: number };

function countFree(c: Compiled, resources: number[], day?: number): number {
  let free = 0;
  for (let s = 0; s < c.slots; s++) {
    if (day !== undefined && Math.floor(s / c.periods) !== day) continue;
    if (resources.every((r) => !c.blocked[r * c.slots + s])) free++;
  }
  return free;
}

export function diagnose(school: School): Finding[] {
  const c = compile(school);
  const out: Finding[] = [];
  const seen = new Set<string>();
  const add = (f: Finding): void => {
    const key = JSON.stringify(f);
    if (!seen.has(key)) out.push(f);
    seen.add(key);
  };
  const lessonId = (li: number): string => school.lessons[li]!.id;
  const lessonsOf = (activities: number[]): string[] => [...new Set(activities.flatMap((a) => c.activities[a]!.parts.map((p) => lessonId(p.lesson))))];
  const rules = requiredRules(school);

  for (const a of c.activities) {
    if (!a.physicalStarts.length) for (const p of a.parts) add({ code: 'noStart', lessonId: lessonId(p.lesson), block: p.block });
  }

  for (const { rule } of rules) {
    if (rule.type !== 'lessons.sameTime') continue;
    const users = new Map<number, Set<string>>();
    for (const id of targetLessons(school, rule)) {
      const li = school.lessons.findIndex((l) => l.id === id);
      const [block] = targetBlocks(school.lessons[li]!, rule.on);
      if (block === undefined) continue;
      const a = c.activities[c.activityOf[li]![block]!]!;
      const students = a.parts.find((p) => p.lesson === li)!.students;
      const here = [...students, ...a.resources.filter((r) => c.resources[r]!.kind === 'teacher' && school.lessons[li]!.teacherIds.includes(c.resources[r]!.id))];
      for (const r of here) users.set(r, (users.get(r) ?? new Set()).add(id));
    }
    for (const [r, lessonIds] of users) {
      const who = c.resources[r]!;
      if (lessonIds.size > 1) add({ code: 'parallelClash', lessonIds: [...lessonIds], id: who.kind === 'teacher' ? who.id : who.classIds[0]! });
    }
  }

  const load = new Array<number>(c.resources.length).fill(0);
  const pairs = new Map<string, number>();
  for (const a of c.activities) {
    for (const r of a.resources) load[r]! += a.length;
    const teachers = a.resources.filter((r) => c.resources[r]!.kind === 'teacher');
    const cohorts = a.resources.filter((r) => c.resources[r]!.kind === 'cohort');
    for (const t of teachers) for (const k of cohorts) if (c.resources[t]!.week === c.resources[k]!.week) pairs.set(`${t} ${k}`, (pairs.get(`${t} ${k}`) ?? 0) + a.length);
  }
  c.resources.forEach((r, i) => {
    if (r.kind === 'room' || !load[i]) return;
    const kind = r.kind === 'teacher' ? ('teacher' as const) : ('class' as const);
    const id = r.kind === 'teacher' ? r.id : r.classIds[0]!;
    const available = countFree(c, [i]);
    if (load[i]! > available) add({ code: 'overloaded', kind, id, ...(r.groupIds.length ? { groupIds: r.groupIds } : {}), needed: load[i]!, available });

    for (const rule of school.rules) {
      if (rule.disabled || !rule.required || rule.type !== `${kind}.maxPerDay`) continue;
      const ids = kind === 'teacher' ? rule.on?.teacherIds : rule.on?.classIds;
      if (ids && !ids.includes(id)) continue;
      const max = resolveParams(getRule(rule.type)!, rule.params, school).max as number;
      let room = 0;
      for (let d = 0; d < c.days; d++) room += Math.min(max, countFree(c, [i], d));
      if (load[i]! > room) add({ code: 'dailyLimit', kind, id, ruleId: rule.id, needed: load[i]!, available: room });
    }
  });
  for (const [key, needed] of pairs) {
    const [t, k] = key.split(' ').map(Number) as [number, number];
    const available = countFree(c, [t, k]);
    // Skip when one of the two is overloaded anyway, that finding says it better.
    if (needed > available && load[t]! <= countFree(c, [t]) && load[k]! <= countFree(c, [k]))
      add({ code: 'pairOverloaded', ids: [c.resources[t]!.id, c.resources[k]!.classIds[0]!], needed, available });
  }

  // Rooms: every lesson whose choices lie inside a set of rooms has to fit into that set.
  for (let w = 0; w < c.weeks; w++) {
    const sets = new Map<string, number[]>();
    const demands: { rooms: number[]; length: number }[] = [];
    for (const a of c.activities) {
      if (!a.weeks.includes(w)) continue;
      for (const p of a.parts) {
        if (!p.rooms.length) continue;
        const rooms = [...new Set(p.rooms)].sort((x, y) => x - y);
        sets.set(rooms.join(), rooms);
        demands.push({ rooms, length: a.length });
      }
    }
    const candidates = new Map(sets);
    const list = [...sets.values()];
    if (list.length <= 60)
      for (const a of list) for (const b of list) if (a.some((r) => b.includes(r))) {
        const u = [...new Set([...a, ...b])].sort((x, y) => x - y);
        candidates.set(u.join(), u);
      }
    const tight: number[][] = [];
    for (const rooms of [...candidates.values()].sort((a, b) => a.length - b.length)) {
      if (tight.some((t) => t.every((r) => rooms.includes(r)))) continue;
      const inside = new Set(rooms);
      const needed = demands.reduce((n, d) => (d.rooms.every((r) => inside.has(r)) ? n + d.length : n), 0);
      const available = rooms.reduce((n, r) => n + countFree(c, [r * c.weeks + w]), 0);
      if (needed <= available) continue;
      tight.push(rooms);
      add({ code: 'roomsOverloaded', roomIds: rooms.map((r) => c.resources[r * c.weeks]!.id), needed, available });
    }
  }

  for (const rule of school.rules) {
    if (rule.disabled || !rule.required || rule.type !== 'lesson.spread' || rule.on?.blocks || rule.on?.blocksOf) continue;
    for (const [li, l] of school.lessons.entries()) {
      if (rule.on?.lessonIds && !rule.on.lessonIds.includes(l.id)) continue;
      if (rule.on?.subjectIds && !rule.on.subjectIds.includes(l.subjectId)) continue;
      if (rule.on?.classIds && !l.audience.some((a) => rule.on!.classIds!.includes(a.classId))) continue;
      if (rule.on?.teacherIds && !l.teacherIds.some((t) => rule.on!.teacherIds!.includes(t))) continue;
      const days = new Set(c.lessonActivities[li]!.flatMap((a) => c.activities[a]!.physicalStarts.map((s) => Math.floor(s / c.periods))));
      if (l.blocks.length > days.size) add({ code: 'notEnoughDays', lessonId: l.id, needed: l.blocks.length, available: days.size });
    }
  }
  // No real week is that long, and the steps below would take too much time.
  if (c.slots > 1000) return out;
  const { starts, stuck } = possibleStarts(c, rules);
  // Whoever has a finding already needs no second one with the same cause.
  const told = new Set(out.flatMap((f) => ('id' in f ? [f.id] : 'ids' in f ? f.ids : [])));
  const people = (stuck ?? []).flatMap((a) => c.activities[a]!.resources.map((r) => c.resources[r]!));
  if (stuck && !people.some((r) => told.has(r.kind === 'teacher' ? r.id : r.classIds[0]!))) add({ code: 'noTime', lessonIds: lessonsOf(stuck) });
  // Without a start for every lesson the sums below would say nothing new.
  if (stuck || starts.some((s) => !s.length)) return out;
  const apart = differentDays(c, rules);
  const endsDay = dayEnds(c, rules);
  const users: number[][] = c.resources.map(() => []);
  for (const a of c.activities) for (const r of a.resources) users[r]!.push(a.index);
  c.resources.forEach((r, i) => {
    if (r.kind === 'room' || !load[i]) return;
    const kind = r.kind === 'teacher' ? ('teacher' as const) : ('class' as const);
    const id = r.kind === 'teacher' ? r.id : r.classIds[0]!;
    if (told.has(id)) return;
    const crowd = crowdedTimes(c, starts, users[i]!);
    const week = crowd ? undefined : weekLimit(c, rules, starts, apart, endsDay, i, users[i]!);
    if (crowd) add({ code: 'timesOverloaded', kind, id, lessonIds: lessonsOf(crowd.activities), needed: crowd.needed, available: crowd.available });
    else if (week && week.available < load[i]!) add({ code: 'weekOverloaded', kind, id, ruleIds: week.ruleIds, needed: load[i]!, available: week.available });
    else if (week) add({ code: 'weekMinimum', kind, id, ruleIds: week.ruleIds, needed: load[i]! });
    if (crowd || week) told.add(id);
  });
  return out;
}
