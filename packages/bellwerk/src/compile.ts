import { roomsFor, targetBlocks, type RuleInstance, type School, type Slot } from './model.js';
import { getRule, resolveParams, targetLessons } from './rules/index.js';

/**
 * Turns a school into flat arrays the planner can work on quickly.
 *
 * Everything that can only do one thing at a time becomes a "resource":
 * teachers, rooms, and student cohorts. A cohort is a set of students who
 * always have the same lessons. Splitting classes into cohorts makes groups
 * simple: "7a / French" and "7a / Latin" use different cohorts and may run
 * at the same time, while "7a" uses all cohorts of the class.
 *
 * When a school has A and B weeks, each resource exists once per week.
 */

export type ResourceKind = 'teacher' | 'cohort' | 'room';

export interface Resource {
  kind: ResourceKind;
  /** Teacher id, room id, or cohort key. */
  id: string;
  /** Classes a cohort belongs to. */
  classIds: string[];
  /** Groups a cohort belongs to, for messages. */
  groupIds: string[];
  week: 0 | 1;
}

export interface Part {
  lesson: number;
  block: number;
  /** Acceptable rooms, best first, as base resource indexes (add the week to get the resource). */
  rooms: number[];
  /** Resource indexes of its own students, without those of lessons it runs in parallel with. */
  students: number[];
}

/** One thing to place: a lesson block, or several blocks that must run in parallel. */
export interface Activity {
  index: number;
  parts: Part[];
  /** Index of the first part in the flat part list. */
  firstPart: number;
  length: number;
  resources: number[];
  /** Weeks in which it takes place. */
  weeks: number[];
  /** Start slots that respect the bell schedule and everyone's blocked times. */
  physicalStarts: number[];
  /** The part of `physicalStarts` that also keeps the required rules about fixed times. */
  starts: number[];
  /** Blocks that required rules keep at least so many days away. 0 means only not at the same time. */
  apart: { activity: number; days: number }[];
  lockedStart: number;
}

export interface Compiled {
  school: School;
  days: number;
  periods: number;
  slots: number;
  weeks: 1 | 2;
  resources: Resource[];
  blocked: Uint8Array;
  activities: Activity[];
  parts: { activity: number; part: Part }[];
  /** Activity index for each lesson and block. */
  activityOf: number[][];
  /** Activities that contain a block of the lesson. */
  lessonActivities: number[][];
}

const MAX_COHORTS_PER_CLASS = 48;

interface CohortDraft {
  key: string;
  classIds: Set<string>;
  /** "class" or "class/group" memberships. */
  members: Set<string>;
  groupIds: Set<string>;
}

/** Works out the student cohorts from class groups and divisions. */
function buildCohorts(school: School): CohortDraft[] {
  const cohorts = new Map<string, CohortDraft>();
  const get = (key: string): CohortDraft => {
    let c = cohorts.get(key);
    if (!c) cohorts.set(key, (c = { key, classIds: new Set(), members: new Set(), groupIds: new Set() }));
    return c;
  };
  for (const cls of school.classes) {
    const divisions = new Map<string, string[]>();
    let explicit = 0;
    for (const g of cls.groups ?? []) {
      if (g.cohorts?.length) {
        explicit++;
        for (const k of g.cohorts) {
          const c = get(`x:${k}`);
          c.classIds.add(cls.id);
          c.members.add(cls.id).add(`${cls.id}/${g.id}`);
          c.groupIds.add(g.id);
        }
      } else {
        const d = g.division ? `d:${g.division}` : `g:${g.id}`;
        divisions.set(d, [...(divisions.get(d) ?? []), g.id]);
      }
    }
    if (explicit && !divisions.size) continue;
    // A lone group leaves the rest of the class behind, so that rest is a cohort too.
    const options = [...divisions.values()].map((ids) => (ids.length === 1 ? [ids[0]!, ''] : ids));
    let combos: string[][] = [[]];
    const total = options.reduce((n, o) => n * o.length, 1);
    if (total <= MAX_COHORTS_PER_CLASS) {
      for (const o of options) combos = combos.flatMap((c) => o.map((g) => [...c, g]));
    } else {
      // Too many combinations. One cohort for each pair of groups from different
      // divisions still finds every clash.
      combos = [];
      for (let i = 0; i < options.length; i++)
        for (let j = i + 1; j < options.length; j++)
          for (const a of options[i]!) for (const b of options[j]!) combos.push([a, b]);
    }
    for (const combo of combos) {
      const groups = combo.filter(Boolean);
      const c = get(`${cls.id}|${combo.join('+')}`);
      c.classIds.add(cls.id);
      c.members.add(cls.id);
      for (const g of groups) {
        c.members.add(`${cls.id}/${g}`);
        c.groupIds.add(g);
      }
    }
  }
  return [...cohorts.values()];
}

/** Blocks that a required "same time" rule ties together become one activity. Blocks are named "lesson#block". */
function parallelGroups(school: School, share: (a: string, b: string) => boolean): Map<string, string[]> {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== undefined && parent.get(r) !== r) r = parent.get(r)!;
    return r;
  };
  const lessons = new Map(school.lessons.map((l) => [l.id, l]));
  const lessonsIn = new Map<string, Set<string>>();
  for (const rule of school.rules) {
    if (rule.type !== 'lessons.sameTime' || !rule.required || rule.disabled) continue;
    const ids = [...new Set(rule.on?.lessonIds ?? [])].filter((id) => lessons.has(id));
    if (ids.length < 2) continue;
    const blocks = ids.map((id) => targetBlocks(lessons.get(id)!, rule.on));
    const shape = (i: number): string => blocks[i]!.map((b) => lessons.get(ids[i]!)!.blocks[b]).join(',') + (lessons.get(ids[i]!)!.week ?? '');
    if (ids.some((_, i) => shape(i) !== shape(0))) continue;
    blocks[0]!.forEach((_, k) => {
      const nodes = ids.map((id, i) => `${id}#${blocks[i]![k]!}`);
      for (const n of nodes)
        if (!parent.has(n)) {
          parent.set(n, n);
          lessonsIn.set(n, new Set([n.slice(0, n.lastIndexOf('#'))]));
        }
      const roots = [...new Set(nodes.map(find))];
      const joined = roots.flatMap((r) => [...lessonsIn.get(r)!]);
      // Two blocks of one lesson, or two lessons of one person, can't run at the same time. Leave such a wish to the ordinary check.
      if (new Set(joined).size < joined.length || joined.some((a, i) => joined.some((b, j) => j > i && share(a, b)))) return;
      for (const r of roots) parent.set(r, roots[0]!);
      lessonsIn.set(roots[0]!, new Set(joined));
    });
  }
  const out = new Map<string, string[]>();
  for (const id of parent.keys()) {
    const root = find(id);
    out.set(root, [...(out.get(root) ?? []), id]);
  }
  return out;
}

export function compile(school: School): Compiled {
  const days = school.days.length;
  const periods = school.periods.length;
  const slots = days * periods;
  const weeks: 1 | 2 = school.lessons.some((l) => l.week) ? 2 : 1;

  // Cohorts with exactly the same lessons behave the same, so one is enough.
  const usedBy = new Map<string, number[]>();
  school.lessons.forEach((l, i) => {
    for (const a of l.audience) {
      const key = a.groupId ? `${a.classId}/${a.groupId}` : a.classId;
      usedBy.set(key, [...(usedBy.get(key) ?? []), i]);
    }
  });
  const seen = new Set<string>();
  const cohorts = buildCohorts(school).filter((c) => {
    const lessons = new Set<number>();
    for (const m of c.members) for (const l of usedBy.get(m) ?? []) lessons.add(l);
    const limits = school.classes.flatMap((x) => (x.groups ?? []).filter((g) => g.blocked?.length && c.members.has(`${x.id}/${g.id}`)).map((g) => `${x.id}/${g.id}`));
    const signature = [[...c.classIds].sort().join(' '), [...lessons].sort((a, b) => a - b).join(','), limits.join(' ')].join('|');
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });

  const base: Omit<Resource, 'week'>[] = [
    ...school.teachers.map((t) => ({ kind: 'teacher' as const, id: t.id, classIds: [], groupIds: [] })),
    ...cohorts.map((c) => ({ kind: 'cohort' as const, id: c.key, classIds: [...c.classIds], groupIds: [...c.groupIds] })),
    ...school.rooms.map((r) => ({ kind: 'room' as const, id: r.id, classIds: [], groupIds: [] })),
  ];
  const resources: Resource[] = base.flatMap((r) => Array.from({ length: weeks }, (_, w) => ({ ...r, week: w as 0 | 1 })));
  const teacherBase = new Map(school.teachers.map((t, i) => [t.id, i]));
  const roomBase = new Map(school.rooms.map((r, i) => [r.id, school.teachers.length + cohorts.length + i]));
  const cohortsOf = new Map<string, number[]>();
  cohorts.forEach((c, i) => {
    for (const m of c.members) cohortsOf.set(m, [...(cohortsOf.get(m) ?? []), school.teachers.length + i]);
  });

  const blocked = new Uint8Array(resources.length * slots);
  const block = (baseIndex: number, list: Slot[] | undefined): void => {
    for (const [d, p] of list ?? []) for (let w = 0; w < weeks; w++) blocked[(baseIndex * weeks + w) * slots + d * periods + p] = 1;
  };
  school.teachers.forEach((t, i) => block(i, t.blocked));
  school.rooms.forEach((r) => block(roomBase.get(r.id)!, r.blocked));
  for (const c of school.classes) {
    for (const i of cohortsOf.get(c.id) ?? []) block(i, c.blocked);
    for (const g of c.groups ?? []) for (const i of cohortsOf.get(`${c.id}/${g.id}`) ?? []) block(i, g.blocked);
  }

  const lessonIndex = new Map(school.lessons.map((l, i) => [l.id, i]));
  const locked = new Map<string, number>();
  for (const p of school.plan) if (p.locked) locked.set(`${p.lessonId}#${p.block}`, p.day * periods + p.period);

  const activities: Activity[] = [];
  const parts: Compiled['parts'] = [];
  const activityOf: number[][] = school.lessons.map((l) => l.blocks.map(() => -1));
  const lessonActivities: number[][] = school.lessons.map(() => []);

  const add = (blocks: { li: number; blockIndex: number }[]): void => {
    const index = activities.length;
    const res = new Set<number>();
    const activityWeeks = new Set<number>();
    let lockedStart = -1;
    const own: Part[] = blocks.map(({ li, blockIndex }) => {
      const l = school.lessons[li]!;
      const ws = weeks === 1 || l.week === undefined ? Array.from({ length: weeks }, (_, w) => w) : [l.week === 'A' ? 0 : 1];
      const audience = l.audience.flatMap((a) => cohortsOf.get(a.groupId ? `${a.classId}/${a.groupId}` : a.classId) ?? []);
      const students = [...new Set(ws.flatMap((w) => audience.map((b) => b * weeks + w)))];
      for (const w of ws) {
        activityWeeks.add(w);
        for (const t of l.teacherIds) res.add(teacherBase.get(t)! * weeks + w);
      }
      for (const r of students) res.add(r);
      activityOf[li]![blockIndex] = index;
      lessonActivities[li]!.push(index);
      const lock = locked.get(`${l.id}#${blockIndex}`);
      if (lock !== undefined && lockedStart < 0) lockedStart = lock;
      return { lesson: li, block: blockIndex, rooms: roomsFor(l, blockIndex).map((r) => roomBase.get(r)!), students };
    });
    const length = school.lessons[blocks[0]!.li]!.blocks[blocks[0]!.blockIndex]!;
    const starts: number[] = [];
    for (let d = 0; d < days; d++)
      nextStart: for (let p = 0; p + length <= periods; p++) {
        const s = d * periods + p;
        for (let k = 0; k < length; k++) {
          if (k > 0 && school.periods[p + k - 1]!.breakAfter) continue nextStart;
          for (const r of res) if (blocked[r * slots + s + k]) continue nextStart;
        }
        starts.push(s);
      }
    const firstPart = parts.length;
    for (const part of own) parts.push({ activity: index, part });
    activities.push({ index, parts: own, firstPart, length, resources: [...res], weeks: [...activityWeeks], physicalStarts: starts, starts, apart: [], lockedStart });
  };

  const members = new Map(school.lessons.map((l) => [l.id, { teachers: l.teacherIds, cohorts: cohorts.filter((c) => l.audience.some((a) => c.members.has(a.groupId ? `${a.classId}/${a.groupId}` : a.classId))) }]));
  const parallel = parallelGroups(school, (a, b) => {
    const [x, y] = [members.get(a)!, members.get(b)!];
    return x.teachers.some((t) => y.teachers.includes(t)) || x.cohorts.some((c) => y.cohorts.includes(c));
  });
  const inGroup = new Map<string, string>();
  for (const [root, ids] of parallel) for (const id of ids) inGroup.set(id, root);
  const done = new Set<string>();
  school.lessons.forEach((l, li) =>
    l.blocks.forEach((_, blockIndex) => {
      const root = inGroup.get(`${l.id}#${blockIndex}`);
      if (root === undefined) return add([{ li, blockIndex }]);
      if (done.has(root)) return;
      done.add(root);
      add(parallel.get(root)!.map((n) => {
        const cut = n.lastIndexOf('#');
        return { li: lessonIndex.get(n.slice(0, cut))!, blockIndex: Number(n.slice(cut + 1)) };
      }));
    }),
  );

  applyRequiredRules(school, { days, periods, activities, activityOf });
  return { school, days, periods, slots, weeks, resources, blocked, activities, parts, activityOf, lessonActivities };
}

/**
 * Some required rules can be built into the search instead of being checked
 * after the fact: rules about fixed times shorten the list of starts, and
 * rules that keep two blocks apart count as a clash. That is much faster.
 * A rule that can't work anyway stays an ordinary check, so that one bad rule
 * costs some points and not whole lessons.
 */
function applyRequiredRules(
  school: School,
  c: { days: number; periods: number; activities: Activity[]; activityOf: number[][] },
): void {
  const lessonIndex = new Map(school.lessons.map((l, i) => [l.id, i]));
  const link = (a: number, b: number, days: number): void => {
    if (a === b || !c.activities[a]!.weeks.some((w) => c.activities[b]!.weeks.includes(w))) return;
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const list = c.activities[x]!.apart;
      const known = list.find((e) => e.activity === y);
      if (known) known.days = Math.max(known.days, days);
      else list.push({ activity: y, days });
    }
  };
  const daysOf = (a: number): Set<number> => new Set(c.activities[a]!.starts.map((s) => Math.floor(s / c.periods)));

  const required = school.rules.filter((r) => r.required && !r.disabled);
  const blocksOf = (rule: RuleInstance, li: number): number[] =>
    targetBlocks(school.lessons[li]!, rule.on).map((b) => c.activityOf[li]![b]!);

  for (const rule of required) {
    if (rule.type !== 'lesson.onlyAt' && rule.type !== 'lesson.between') continue;
    const params = resolveParams(getRule(rule.type)!, rule.params, school);
    const ok = new Uint8Array(c.days * c.periods);
    if (rule.type === 'lesson.onlyAt') for (const [d, p] of params.slots as Slot[]) ok[d * c.periods + p] = 1;
    else for (let d = 0; d < c.days; d++) for (let p = params.from as number; p <= (params.to as number); p++) ok[d * c.periods + p] = 1;
    for (const id of targetLessons(school, rule, lessonIndex))
      for (const ai of blocksOf(rule, lessonIndex.get(id)!)) {
        const a = c.activities[ai]!;
        const starts = a.starts.filter((s) => {
          for (let k = 0; k < a.length; k++) if (!ok[s + k]) return false;
          return true;
        });
        if (starts.length) a.starts = starts;
      }
  }
  for (const rule of required) {
    if (rule.type === 'lesson.spread') {
      const days = resolveParams(getRule(rule.type)!, rule.params, school).days as number;
      for (const id of targetLessons(school, rule, lessonIndex)) {
        const blocks = blocksOf(rule, lessonIndex.get(id)!);
        const possible = new Set(blocks.flatMap((b) => [...daysOf(b)]));
        const spread = Math.max(...possible) - Math.min(...possible);
        if (blocks.length > possible.size || (blocks.length - 1) * days > spread) continue;
        for (const x of blocks) for (const y of blocks) link(x, y, days);
      }
    } else if (rule.type === 'lessons.notOnSameDay' || rule.type === 'lessons.notAtSameTime') {
      const groups = targetLessons(school, rule, lessonIndex).map((id) => blocksOf(rule, lessonIndex.get(id)!));
      const all = groups.flat();
      const days = rule.type === 'lessons.notOnSameDay' ? (resolveParams(getRule(rule.type)!, rule.params, school).days as number) : 0;
      if (days) {
        const possible = new Set(all.flatMap((b) => [...daysOf(b)]));
        if (groups.length > possible.size || (groups.length - 1) * days > Math.max(...possible) - Math.min(...possible)) continue;
      }
      if (all.length > 60) continue;
      groups.forEach((g, i) => {
        for (const other of groups.slice(i + 1)) for (const x of g) for (const y of other) link(x, y, days);
      });
    }
  }
}
