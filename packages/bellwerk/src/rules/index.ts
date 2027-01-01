import type { RuleInstance, School } from '../model.js';
import { lessonRules } from './lesson.js';
import { personRules } from './person.js';
import type { ParamSpecs, Rule } from './types.js';

export * from './types.js';

const registry = new Map<string, Rule>();

/** Adds a rule. Everything else (planner, checks, app, command line) picks it up from here. */
export function registerRule(rule: Rule): void {
  if (registry.has(rule.type)) throw new Error(`There already is a rule called "${rule.type}"`);
  registry.set(rule.type, rule);
}
[...personRules, ...lessonRules].forEach(registerRule);

export const getRule = (type: string): Rule | undefined => registry.get(type);
export const listRules = (): Rule[] => [...registry.values()];

/** Fills in defaults and turns "counted from the end" periods into real ones. */
export function resolveParams(rule: Rule, given: Record<string, unknown> | undefined, school: School): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const nPeriods = school.periods.length;
  for (const [key, spec] of Object.entries(rule.params as ParamSpecs)) {
    const value = given?.[key];
    if (spec.kind === 'slots') {
      out[key] = Array.isArray(value)
        ? value.filter((s) => Array.isArray(s) && s[0] < school.days.length && s[1] < nPeriods)
        : spec.default;
      continue;
    }
    let n = typeof value === 'number' && Number.isFinite(value) ? value : spec.default;
    if (spec.kind === 'period') {
      if (n < 0) n += nPeriods;
      n = Math.min(Math.max(0, n), nPeriods - 1);
    }
    // A file can hold any number, but rules count whole things.
    out[key] = Math.max(0, Math.round(n));
  }
  return out;
}

/** Lesson ids a rule applies to. `known` saves collecting the lesson ids again for every rule. */
export function targetLessons(school: School, rule: RuleInstance, known?: { has(id: string): boolean }): string[] {
  const on = rule.on;
  if (!on) return school.lessons.map((l) => l.id);
  if (on.lessonIds && getRule(rule.type)?.scope === 'lessons') {
    // "One after the other" needs the order in which the lessons were picked.
    const ids = known ?? new Set(school.lessons.map((l) => l.id));
    return [...new Set(on.lessonIds)].filter((id) => ids.has(id));
  }
  return school.lessons
    .filter(
      (l) =>
        (!on.lessonIds || on.lessonIds.includes(l.id)) &&
        (!on.subjectIds || on.subjectIds.includes(l.subjectId)) &&
        (!on.teacherIds || l.teacherIds.some((t) => on.teacherIds!.includes(t))) &&
        (!on.classIds || l.audience.some((a) => on.classIds!.includes(a.classId))),
    )
    .map((l) => l.id);
}

/** A starting set of rules that suits most schools. */
export function defaultRules(): RuleInstance[] {
  return [
    { id: 'no-gaps', type: 'class.noGaps', required: true, params: { max: 0 } },
    { id: 'spread', type: 'lesson.spread', required: true, params: { days: 1 } },
    { id: 'start', type: 'class.startBy', weight: 6, params: { period: 0, lateDays: 0 } },
    { id: 'teacher-gaps', type: 'teacher.maxGaps', weight: 4, params: { max: 2 } },
    { id: 'teacher-day', type: 'teacher.maxPerDay', weight: 6, params: { max: 7 } },
  ];
}
