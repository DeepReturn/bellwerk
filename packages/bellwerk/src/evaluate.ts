import type { Compiled } from './compile.js';
import { targetBlocks, type RuleInstance, type RuleTarget } from './model.js';
import { getRule, LessonView, PersonView, resolveParams, targetLessons, type LessonRule, type PersonRule, type Report, type Rule } from './rules/index.js';
import type { State } from './state.js';

/** What one broken required rule counts, against 1 to 10 for a wish. */
export const REQUIRED_FACTOR = 100;

/** One rule applied to one teacher, cohort or lesson. */
export interface Evaluator {
  instance: RuleInstance;
  rule: Rule;
  /** Cost of one penalty point while planning. */
  factor: number;
  /** Resource index for person rules, -1 for lesson rules. */
  resource: number;
  /** Resources whose week the rule looks at. */
  watch: number[];
  /** Lesson indexes for lesson rules. */
  lessons: number[];
  run(report?: Report): number;
}

export interface EvaluatorSet {
  list: Evaluator[];
  /** Evaluators to update when an activity moves. */
  ofActivity: number[][];
}

export function buildEvaluators(c: Compiled, state: State): EvaluatorSet {
  const { school } = c;
  const list: Evaluator[] = [];
  const views = new Map<number, PersonView>();
  const viewOf = (r: number): PersonView => {
    let v = views.get(r);
    if (!v) views.set(r, (v = new PersonView(state, r)));
    return v;
  };
  const lessonIndex = new Map(school.lessons.map((l, i) => [l.id, i]));
  const partOf = new Map<string, number>();
  c.parts.forEach((p, i) => partOf.set(`${p.part.lesson}#${p.part.block}`, i));
  const lessonView = (lessons: number[], on?: RuleTarget): LessonView =>
    new LessonView(
      state,
      lessons.flatMap((li) =>
        targetBlocks(school.lessons[li]!, on).map((block, rank) => ({
          part: partOf.get(`${li}#${block}`)!,
          activity: c.activityOf[li]![block]!,
          lesson: li,
          block: rank,
          length: school.lessons[li]!.blocks[block]!,
        })),
      ),
    );

  const inUse = new Set(c.activities.flatMap((a) => a.resources));
  const crowd = new Map<string, number>();
  for (const r of c.resources) if (r.kind === 'cohort' && r.week === 0) crowd.set(r.classIds[0]!, (crowd.get(r.classIds[0]!) ?? 0) + 1);
  for (const instance of school.rules) {
    if (instance.disabled) continue;
    const rule = getRule(instance.type);
    if (!rule) continue;
    const params = resolveParams(rule, instance.params, school) as any;
    const factor = instance.required ? REQUIRED_FACTOR : (instance.weight ?? 5);
    const base = { instance, rule, factor };
    if (rule.scope === 'teacher' || rule.scope === 'class') {
      const kind = rule.scope === 'teacher' ? 'teacher' : 'cohort';
      const ids = rule.scope === 'teacher' ? instance.on?.teacherIds : instance.on?.classIds;
      c.resources.forEach((r, resource) => {
        if (r.kind !== kind || !inUse.has(resource)) return;
        if (ids && !(kind === 'teacher' ? ids.includes(r.id) : r.classIds.some((id) => ids.includes(id)))) return;
        const view = viewOf(resource);
        const { check } = rule as PersonRule;
        // A class split into many cohorts would shout over all others, because one
        // awkward lesson breaks the rule for each of its cohorts.
        const share = kind === 'cohort' ? 1 / (crowd.get(r.classIds[0]!) ?? 1) : 1;
        list.push({ ...base, factor: factor * share, resource, watch: [resource], lessons: [], run: (report) => check(view, params, report) });
      });
    } else {
      const lessons = targetLessons(school, instance, lessonIndex).map((id) => lessonIndex.get(id)!);
      const sets = rule.scope === 'lesson' ? lessons.filter((li) => school.lessons[li]!.blocks.length).map((li) => [li]) : [lessons];
      for (const set of sets) {
        if (!set.length) continue;
        // One block can't be spread or change rooms, so skip those checks.
        if (rule.type === 'lesson.spread' && school.lessons[set[0]!]!.blocks.length < 2) continue;
        const view = lessonView(set, instance.on);
        const { check, watchesStudents } = rule as LessonRule;
        const watch = watchesStudents
          ? [...new Set(set.flatMap((li) => c.activityOf[li]!.flatMap((_, b) => c.parts[partOf.get(`${li}#${b}`)!]!.part.students)))]
          : [];
        list.push({ ...base, resource: -1, watch, lessons: set, run: (report) => check(view, params, report) });
      }
    }
  }

  const byResource = new Map<number, number[]>();
  const byLesson = new Map<number, number[]>();
  list.forEach((e, i) => {
    for (const r of e.watch) byResource.set(r, [...(byResource.get(r) ?? []), i]);
    for (const l of e.lessons) {
      const known = byLesson.get(l);
      if (known) known.push(i);
      else byLesson.set(l, [i]);
    }
  });
  const ofActivity = c.activities.map((a) => {
    const set = new Set<number>();
    for (const r of a.resources) for (const e of byResource.get(r) ?? []) set.add(e);
    for (const p of a.parts) for (const e of byLesson.get(p.lesson) ?? []) set.add(e);
    return [...set];
  });
  return { list, ofActivity };
}
