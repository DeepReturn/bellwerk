import { compile } from './compile.js';
import { buildEvaluators, REQUIRED_FACTOR } from './evaluate.js';
import type { School, Slot, Week } from './model.js';
import type { Score } from './solver.js';
import { State } from './state.js';

/** Two lessons that need the same teacher, students or room at the same time. */
export interface Clash {
  kind: 'teacher' | 'class' | 'room';
  /** Teacher, class or room id. */
  id: string;
  day: number;
  period: number;
  lessonIds: string[];
}

/** A lesson placed at a time when someone is blocked. */
export interface BlockedUse {
  kind: 'teacher' | 'class' | 'room';
  id: string;
  day: number;
  period: number;
  lessonId: string;
}

export interface BrokenRule {
  ruleId: string;
  type: string;
  required: boolean;
  /** Penalty points before the weight. */
  amount: number;
  who: { teacherId?: string; classIds?: string[]; groupIds?: string[]; lessonIds?: string[] };
  week?: Week;
  slots: Slot[];
}

export interface PlanCheck {
  score: Score;
  clashes: Clash[];
  blocked: BlockedUse[];
  /** Lessons that run over a break, and the period before it. */
  acrossBreak: { lessonId: string; day: number; period: number }[];
  broken: BrokenRule[];
  unplaced: { lessonId: string; block: number }[];
}

/** Checks a plan, however it was made. Unlike the planner, it can describe plans with clashes. */
export function checkPlan(school: School): PlanCheck {
  const free: School = { ...school, plan: school.plan.map(({ locked: _, ...p }) => p) };
  const c = compile(free);
  const lessonIndex = new Map(school.lessons.map((l, i) => [l.id, i]));
  const roomBase = new Map(school.rooms.map((r, i) => [r.id, c.resources.length / c.weeks - school.rooms.length + i]));

  const clashes = new Map<string, Clash>();
  const blocked = new Map<string, BlockedUse>();
  const cells = new Map<number, string[]>();
  const acrossBreak: PlanCheck['acrossBreak'] = [];
  const placed = new Set<string>();
  const describe = (resource: number): { kind: Clash['kind']; id: string } => {
    const r = c.resources[resource]!;
    return r.kind === 'cohort' ? { kind: 'class', id: r.classIds[0]! } : { kind: r.kind, id: r.id };
  };

  // Lessons are looked at one by one here, also those that a rule ties together.
  const single = compile({ ...free, rules: [] });
  for (const p of school.plan) {
    const li = lessonIndex.get(p.lessonId);
    const activity = li === undefined ? undefined : single.activities[single.activityOf[li]![p.block]!];
    if (!activity) continue;
    placed.add(`${p.lessonId}#${p.block}`);
    const before = school.periods.findIndex((x, i) => x.breakAfter && i >= p.period && i < p.period + activity.length - 1);
    if (before >= 0) acrossBreak.push({ lessonId: p.lessonId, day: p.day, period: before });
    const room = p.roomId === undefined ? undefined : roomBase.get(p.roomId);
    const resources = [...activity.resources, ...(room === undefined ? [] : activity.weeks.map((w) => room * c.weeks + w))];
    for (const r of resources)
      for (let k = 0; k < activity.length && p.period + k < c.periods; k++) {
        const period = p.period + k;
        const cell = r * c.slots + p.day * c.periods + period;
        const who = describe(r);
        const key = `${who.kind} ${who.id} ${p.day} ${period}`;
        if (single.blocked[cell]) blocked.set(`${key} ${p.lessonId}`, { ...who, day: p.day, period, lessonId: p.lessonId });
        const others = cells.get(cell);
        if (!others) {
          cells.set(cell, [p.lessonId]);
          continue;
        }
        others.push(p.lessonId);
        const clash = clashes.get(key) ?? { ...who, day: p.day, period, lessonIds: [] };
        clash.lessonIds = [...new Set([...clash.lessonIds, ...others])];
        clashes.set(key, clash);
      }
  }

  const loose: School = { ...free, rules: free.rules.map((r) => ({ ...r })) };
  // Without the merge of parallel lessons, a pulled-apart pair shows up as a broken rule.
  const forRules = compile({ ...loose, rules: loose.rules.filter((r) => r.type !== 'lessons.sameTime') });
  const state = new State({ ...forRules, school: loose });
  state.loadPlan(free.plan);
  const evaluators = buildEvaluators({ ...forRules, school: loose }, state);
  const broken: BrokenRule[] = [];
  let required = 0;
  let wishes = 0;
  for (const e of evaluators.list) {
    const slots: Slot[] = [];
    const amount = e.run((s) => slots.push(...s));
    if (amount <= 0) continue;
    if (e.instance.required) required += (amount * e.factor) / REQUIRED_FACTOR;
    else wishes += amount * e.factor;
    const r = e.resource >= 0 ? c.resources[e.resource]! : undefined;
    broken.push({
      ruleId: e.instance.id,
      type: e.instance.type,
      required: !!e.instance.required,
      amount,
      who: !r
        ? { lessonIds: e.lessons.map((l) => school.lessons[l]!.id) }
        : r.kind === 'teacher'
          ? { teacherId: r.id }
          : { classIds: r.classIds, groupIds: r.groupIds },
      ...(r && c.weeks === 2 ? { week: r.week === 0 ? ('A' as const) : ('B' as const) } : {}),
      slots,
    });
  }
  const unplaced = school.lessons.flatMap((l) =>
    l.blocks.map((_, block) => ({ lessonId: l.id, block })).filter((b) => !placed.has(`${b.lessonId}#${b.block}`)),
  );
  const round = (n: number): number => Math.round(n * 1000) / 1000;
  return {
    score: { unplaced: unplaced.length, required: round(required), wishes: round(wishes) },
    clashes: [...clashes.values()],
    blocked: [...blocked.values()],
    acrossBreak,
    broken: broken.sort((a, b) => Number(b.required) - Number(a.required) || b.amount - a.amount),
    unplaced,
  };
}
