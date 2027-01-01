import type { Compiled, Resource } from './compile.js';
import { targetBlocks, type RuleInstance, type School, type Slot } from './model.js';
import { getRule, resolveParams, targetLessons } from './rules/index.js';

/**
 * Upper limits that follow from several required rules together. Everything
 * here leaves something out and never adds anything, so when even that doesn't
 * fit, the real timetable can't either.
 */

type Params = Record<string, number> & { slots: Slot[] };
interface Needed {
  rule: RuleInstance;
  params: Params;
}

export const requiredRules = (school: School): Needed[] =>
  school.rules
    .filter((r) => r.required && !r.disabled && getRule(r.type))
    .map((rule) => ({ rule, params: resolveParams(getRule(rule.type)!, rule.params, school) as Params }));

const appliesTo = (rule: RuleInstance, r: Resource): boolean => {
  if (rule.type.startsWith('teacher.')) return r.kind === 'teacher' && (!rule.on?.teacherIds || rule.on.teacherIds.includes(r.id));
  return rule.type.startsWith('class.') && r.kind === 'cohort' && (!rule.on?.classIds || r.classIds.some((id) => rule.on!.classIds!.includes(id)));
};

/** Activities of a rule, by lesson and then by block. */
const ruleActivities = (c: Compiled, rule: RuleInstance): number[][] => {
  let index = lessonIndex.get(c);
  if (!index) lessonIndex.set(c, (index = new Map(c.school.lessons.map((l, i) => [l.id, i]))));
  // Large schools have hundreds of rules for two lessons each, so don't go through all lessons for those.
  const ids = rule.type.startsWith('lessons.') && rule.on?.lessonIds ? [...new Set(rule.on.lessonIds)].filter((id) => index.has(id)) : targetLessons(c.school, rule);
  return ids.map((id) => index.get(id)!).map((li) => targetBlocks(c.school.lessons[li]!, rule.on).map((b) => c.activityOf[li]![b]!));
};
const lessonIndex = new WeakMap<Compiled, Map<string, number>>();

/**
 * Starts of each activity that are left when every pair of lessons that
 * depend on each other is compared. Returns the activities that have none.
 */
export function possibleStarts(c: Compiled, rules: Needed[]): { starts: number[][]; stuck?: number[] } {
  const starts = c.activities.map((a) => (a.lockedStart >= 0 ? [a.lockedStart] : a.physicalStarts));
  if (starts.some((s) => !s.length)) return { starts };
  const keep = (a: number, test: (s: number) => boolean): boolean => {
    const left = starts[a]!.filter(test);
    if (left.length === starts[a]!.length) return false;
    starts[a] = left;
    return true;
  };
  /** Two activities on the same day, where b starts between "from" and "to" periods after a. */
  const pairs: { a: number; b: number; from: number; to: number }[] = [];
  /** Keeps the starts of a that have a start of b close enough. */
  const keepNear = (a: number, b: number, from: number, to: number): boolean => {
    const before = new Int32Array(c.slots + 1);
    for (const t of starts[b]!) before[t + 1] = 1;
    for (let s = 0; s < c.slots; s++) before[s + 1]! += before[s]!;
    return keep(a, (s) => {
      const first = s - (s % c.periods);
      const [low, high] = [Math.max(first, s + from), Math.min(first + c.periods - 1, s + to)];
      return low <= high && before[high + 1]! > before[low]!;
    });
  };
  const within = (ok: Uint8Array, a: number): boolean => {
    keep(a, (s) => {
      for (let k = 0; k < c.activities[a]!.length; k++) if (!ok[s + k]) return false;
      return true;
    });
    return !starts[a]!.length;
  };
  for (const { rule, params } of rules) {
    if (rule.type === 'lesson.onlyAt' || rule.type === 'lesson.between') {
      const ok = new Uint8Array(c.slots);
      if (rule.type === 'lesson.onlyAt') for (const [d, p] of params.slots) ok[d * c.periods + p] = 1;
      else for (let s = 0; s < c.slots; s++) if (s % c.periods >= params.from! && s % c.periods <= params.to!) ok[s] = 1;
      for (const a of ruleActivities(c, rule).flat()) if (within(ok, a)) return { starts, stuck: [a] };
    } else if (rule.type.endsWith('.avoidTimes') || (rule.type === 'class.endBy' && !params.lateDays)) {
      const ok = new Uint8Array(c.slots).fill(1);
      if (rule.type === 'class.endBy') for (let s = 0; s < c.slots; s++) ok[s] = s % c.periods <= params.period! ? 1 : 0;
      else for (const [d, p] of params.slots) ok[d * c.periods + p] = 0;
      for (const a of c.activities) if (a.resources.some((r) => appliesTo(rule, c.resources[r]!)) && within(ok, a.index)) return { starts, stuck: [a.index] };
    } else if (/^lessons\.(backToBack|adjacent|sameDay|sameTime)$/.test(rule.type)) {
      const lessons = ruleActivities(c, rule);
      for (let k = 0; k < Math.max(0, ...lessons.map((l) => l.length)); k++) {
        const row = lessons.flatMap((l) => (l[k] === undefined ? [] : [l[k]!]));
        for (let i = 1; i < row.length; i++) {
          const [a, b] = [row[i - 1]!, row[i]!];
          const [la, lb] = [c.activities[a]!.length, c.activities[b]!.length];
          if (rule.type === 'lessons.sameTime') pairs.push({ a, b, from: 0, to: 0 });
          else if (rule.type === 'lessons.backToBack') pairs.push({ a, b, from: la, to: la });
          else if (rule.type === 'lessons.sameDay' || row.length > 2) pairs.push({ a, b, from: -c.periods, to: c.periods });
          else pairs.push({ a, b, from: -lb, to: la });
        }
      }
    }
  }
  const users = new Map<number, number[]>();
  for (const a of c.activities) for (const r of a.resources) users.set(r, [...(users.get(r) ?? []), a.index]);
  const fixed = new Set<number>();
  for (let changed = true; changed; ) {
    changed = false;
    for (const { a, b, from, to } of pairs) {
      const less = a !== b && [keepNear(a, b, from, to), keepNear(b, a, -to, -from)];
      if (!starts[a]!.length || !starts[b]!.length) return { starts, stuck: [a, b] };
      if (less && (less[0] || less[1])) changed = true;
    }
    // A lesson with a single start left takes that time away from everyone in it.
    for (const a of c.activities) {
      if (starts[a.index]!.length !== 1 || fixed.has(a.index)) continue;
      fixed.add(a.index);
      changed = true;
      const from = starts[a.index]![0]!;
      for (const b of new Set(a.resources.flatMap((r) => users.get(r)!))) {
        if (b === a.index) continue;
        keep(b, (s) => s >= from + a.length || s + c.activities[b]!.length <= from);
        if (!starts[b]!.length) return { starts, stuck: [a.index, b] };
      }
    }
  }
  return { starts };
}

/** Lessons that together have more periods than there are times they could take. They may never overlap. */
export function crowdedTimes(c: Compiled, starts: number[][], activities: number[]): { activities: number[]; needed: number; available: number } | undefined {
  const taken = new Int32Array(c.slots).fill(-1);
  const units = activities.flatMap((a) => {
    const slots = new Set<number>();
    for (const s of starts[a]!) for (let k = 0; k < c.activities[a]!.length; k++) slots.add(s + k);
    return Array.from({ length: c.activities[a]!.length }, () => ({ a, slots }));
  });
  for (let u = 0; u < units.length; u++) {
    const seen = new Set<number>();
    const place = (i: number): boolean => {
      for (const s of units[i]!.slots) if (taken[s]! < 0) return (taken[s] = i), true;
      for (const s of units[i]!.slots) {
        if (seen.has(s)) continue;
        seen.add(s);
        if (place(taken[s]!)) return (taken[s] = i), true;
      }
      return false;
    };
    if (place(u)) continue;
    const list = [...new Set([units[u]!.a, ...[...seen].map((s) => units[taken[s]!]!.a)])].sort((a, b) => a - b);
    return { activities: list, needed: list.reduce((n, a) => n + c.activities[a]!.length, 0), available: seen.size };
  }
  return undefined;
}

/** Sets of activities that all need different days, for everyone. */
export const differentDays = (c: Compiled, rules: Needed[]): number[][] =>
  rules.flatMap(({ rule }) => {
    if (rule.type === 'lesson.spread') return ruleActivities(c, rule);
    if (rule.type !== 'lessons.notOnSameDay') return [];
    const lessons = ruleActivities(c, rule);
    return lessons.every((l) => l.length === 1) ? [lessons.flat()] : [];
  }).filter((l) => l.length > 1);

/** Activities that have to be the last of the day for their students, so only one fits on each day. */
export const dayEnds = (c: Compiled, rules: Needed[]): Set<number> => new Set(rules.flatMap(({ rule }) => (rule.type === 'lesson.endsDay' ? ruleActivities(c, rule).flat() : [])));

const bits = (m: number): number => {
  let n = 0;
  for (; m; m &= m - 1) n++;
  return n;
};

const picks: number[][] = [];
/** Choices of some days out of n. All of them in a normal week, only the smallest and largest when there are many days. */
const picksOf = (n: number): number[] =>
  (picks[n] ??= Array.from({ length: 1 << n }, (_, m) => m).filter((m) => n <= 7 || bits(m) <= 1 || bits(m) >= n - 1));

/** How many periods a person can have on a day, one bit per number: on any day, and when the afternoon stays free. */
function dayLoads(c: Compiled, r: number, d: number, lengths: number[][], limits: { max: number; min: number; row: number; gaps: number; idle: number; from: number }): [number, number] {
  let any = 0;
  let morning = 0;
  // Loads that are possible so far, by period, gaps and lessons in a row. Before the first lesson, "gaps" counts the idle periods.
  // Without a limit on gaps or rows there is nothing to count.
  const P = c.periods;
  const G = Math.min(P, Math.max(limits.gaps === 99 ? 0 : limits.gaps, limits.idle === 99 ? 0 : limits.idle)) + 1;
  const R = limits.row >= P ? 1 : limits.row + 1;
  const state = new Int32Array((P + 1) * G * R * 2);
  const at = (p: number, gaps: number, row: number, on: number): number => ((p * G + gaps) * R + row) * 2 + on;
  state[at(0, 0, 0, 0)] = 1;
  for (let p = 0; p <= P; p++) {
    const here = d * P + p;
    const free = p < P && !c.blocked[r * c.slots + here] ? 1 : 0;
    for (let gaps = 0; gaps < G; gaps++)
      for (let row = 0; row < R; row++)
        for (let on = 0; on < 2; on++) {
          const loads = state[at(p, gaps, row, on)]!;
          if (!loads) continue;
          if (on) {
            any |= loads;
            if (p <= limits.from) morning |= loads;
          }
          if (p === P) continue;
          const limit = on ? limits.gaps : limits.idle;
          if (limit === 99 || gaps + free <= limit) state[at(p + 1, limit === 99 ? 0 : gaps + free, 0, on)]! |= loads;
          for (const n of lengths[here]!) if (R === 1 || row + n < R) state[at(p + n, on ? gaps : 0, R === 1 ? 0 : row + n, 1)]! |= loads << n;
        }
  }
  let allowed = 0;
  for (let n = Math.max(1, limits.min); n <= Math.min(P, limits.max); n++) allowed |= 1 << n;
  return [any & allowed, morning & allowed];
}

/**
 * Whether the lessons of one person can be shared out over the days, given all
 * of the rules about their week. Returns how many periods fit at most, or the
 * full number when they fit but the minimums can't be kept.
 */
export function weekLimit(c: Compiled, rules: Needed[], starts: number[][], apart: number[][], endsDay: Set<number>, r: number, activities: number[]): { available: number; ruleIds: string[] } | undefined {
  if (c.periods > 30 || c.days > 14) return undefined;
  const week = { max: 99, min: 1, row: 99, gaps: 99, idle: 99, from: 99, maxDays: c.days, minDays: 0, afternoons: 99 };
  const ruleIds: string[] = [];
  for (const { rule, params } of rules) {
    if (!appliesTo(rule, c.resources[r]!)) continue;
    const low = (key: keyof typeof week, n: number): void => void (week[key] = Math.min(week[key], n));
    const what = rule.type.slice(rule.type.indexOf('.') + 1);
    if (what === 'maxPerDay') low('max', params.max!);
    else if (what === 'minPerDay') week.min = Math.max(week.min, params.min!);
    else if (what === 'maxInARow') low('row', params.max!);
    else if (what === 'maxGapsPerDay' || what === 'maxGaps' || what === 'noGaps') low('gaps', params.max!);
    else if (what === 'startBy' && !params.lateDays) low('idle', params.period!);
    else if (what === 'maxDays') low('maxDays', params.max!);
    else if (what === 'minDays') week.minDays = Math.max(week.minDays, params.min!);
    else if (what === 'maxAfternoons' && week.from === 99) [week.from, week.afternoons] = [params.from!, params.max!];
    else continue;
    ruleIds.push(rule.id);
  }
  // Without any such rule the free times are all that counts, and crowdedTimes() looks at those.
  if (!ruleIds.length && !activities.some((a) => endsDay.has(a))) return undefined;
  const lengths: number[][] = Array.from({ length: c.slots }, () => []);
  const daysOf = new Map<number, number>();
  let total = 0;
  for (const a of activities) {
    const n = c.activities[a]!.length;
    total += n;
    let days = 0;
    for (const s of starts[a]!) {
      days |= 1 << Math.floor(s / c.periods);
      if (!lengths[s]!.includes(n)) lengths[s]!.push(n);
    }
    daysOf.set(a, days);
  }
  const loads = Array.from({ length: c.days }, (_, d) => dayLoads(c, r, d, lengths, week));
  const top = (mask: number): number => (mask ? 31 - Math.clz32(mask) : 0);
  const usable = loads.map((_, d) => d).filter((d) => loads[d]![0]).sort((a, b) => top(loads[b]![0]) - top(loads[a]![0]));

  // Each activity counts in one set of different days only, otherwise it would count twice.
  const sets: number[][] = [];
  const left = new Set(activities);
  const last = activities.filter((a) => endsDay.has(a) && c.activities[a]!.parts.every((p) => p.students.includes(r)));
  for (const list of [last, ...apart]) {
    const set = list.filter((a) => left.has(a));
    if (set.length < 2) continue;
    sets.push(set.sort((a, b) => c.activities[a]!.length - c.activities[b]!.length));
    for (const a of set) left.delete(a);
  }
  const known = new Map<number, number>();
  /** Most periods that can take place on these days. */
  const reach = (days: number): number => {
    let n = known.get(days);
    if (n !== undefined) return n;
    n = 0;
    for (const a of left) if (daysOf.get(a)! & days) n += c.activities[a]!.length;
    for (const set of sets) {
      const can = set.filter((a) => daysOf.get(a)! & days);
      const room = bits(can.reduce((m, a) => m | daysOf.get(a)!, 0) & days);
      for (const a of can.slice(Math.max(0, can.length - room))) n += c.activities[a]!.length;
    }
    known.set(days, n);
    return n;
  };
  let best = 0;
  let budget = 20_000;
  const tops = loads.map(([any]) => top(any));
  const mornings = loads.map(([, morning]) => top(morning));
  const lows = loads.map(([any]) => 31 - Math.clz32(any & -any));
  /** Whether the lessons fit on exactly these days. Also keeps the most periods seen so far in "best". */
  const fits = (list: number[]): boolean => {
    let most = Infinity;
    let short = false;
    budget--;
    const sum = list.reduce((n, d) => n + tops[d]!, 0);
    if (sum < total && sum <= best) return false;
    for (const pick of picksOf(list.length)) {
      // The picked days hold what their rules allow, the others what can get there.
      budget--;
      let others = 0;
      let room = 0;
      let least = 0;
      const extra: number[] = [];
      for (let i = 0; i < list.length; i++) {
        const d = list[i]!;
        if (pick & (1 << i)) {
          room += mornings[d]!;
          if (tops[d]! > mornings[d]!) extra.push(tops[d]! - mornings[d]!);
        } else {
          others |= 1 << d;
          least += lows[d]!;
        }
      }
      if (extra.length > week.afternoons) extra.sort((a, b) => b - a).length = week.afternoons;
      for (const n of extra) room += n;
      const reached = reach(others);
      most = Math.min(most, room + reached);
      if (least > reached) short = true;
      if (most < total && most <= best) return false;
    }
    best = Math.max(best, Math.min(total, most));
    if (short || most < total) return false;
    let sums = new Set([0]);
    for (const d of list) {
      const next = new Set<number>();
      for (const s of sums) for (let n = 1; n <= c.periods; n++) if (loads[d]![0] & (1 << n) && s + n <= total) next.add(s + n);
      sums = next;
    }
    return sums.has(total);
  };
  const choose = (list: number[], from: number, size: number): boolean => {
    if (budget < 0) return true;
    if (list.length === size) return fits(list);
    for (let i = from; i <= usable.length - (size - list.length); i++) if (choose([...list, usable[i]!], i + 1, size)) return true;
    return false;
  };
  for (let size = Math.min(week.maxDays, usable.length); size >= Math.max(1, week.minDays); size--) if (choose([], 0, size)) return undefined;
  return budget < 0 ? undefined : { available: best, ruleIds };
}

