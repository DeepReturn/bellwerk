import type { School } from './model.js';
import { isVoid } from './substitute.js';

export interface Workload {
  teacherId: string;
  /** Periods a week by the lesson list. A lesson every other week counts half. */
  periods: number;
  target?: number;
  /** `periods` minus `target`. */
  difference?: number;
  /** Free periods between lessons a week, from the plan, averaged over A and B weeks. */
  gaps: number;
  /** Days with lessons, in either week. */
  days: number;
  duties: number;
  /** Periods taught for others, and periods others taught for them, over all dates in the file. */
  covered: number;
  missed: number;
}

/** What each teacher does, for the staff list and for fair duties. */
export function workloads(school: School): Workload[] {
  const lessons = new Map(school.lessons.map((l) => [l.id, l]));
  return school.teachers.map((t) => {
    const mine = school.lessons.filter((l) => l.teacherIds.includes(t.id));
    const periods = mine.reduce((sum, l) => sum + l.blocks.reduce((a, b) => a + b, 0) * (l.week ? 0.5 : 1), 0);
    const plan = school.plan.filter((p) => lessons.get(p.lessonId)?.teacherIds.includes(t.id));
    let gaps = 0;
    for (const week of ['A', 'B'] as const)
      school.days.forEach((_, day) => {
        const busy = new Set<number>();
        for (const p of plan) {
          const l = lessons.get(p.lessonId)!;
          if (p.day !== day || (l.week && l.week !== week)) continue;
          for (let k = 0; k < (l.blocks[p.block] ?? 1); k++) busy.add(p.period + k);
        }
        // Like in the rules, blocked times are no gaps.
        const [first, last] = [Math.min(...busy), Math.max(...busy)];
        const off = new Set((t.blocked ?? []).filter(([d, p]) => d === day && p > first && p < last && !busy.has(p)).map(([, p]) => p));
        if (busy.size) gaps += (last - first + 1 - busy.size - off.size) / 2;
      });
    const length = (c: { lessonId: string; block: number }): number => lessons.get(c.lessonId)?.blocks[c.block] ?? 0;
    const covers = (school.covers ?? []).filter((c) => !isVoid(school, c));
    return {
      teacherId: t.id,
      periods,
      ...(t.target !== undefined ? { target: t.target, difference: Math.round((periods - t.target) * 100) / 100 } : {}),
      gaps,
      days: new Set(plan.map((p) => p.day)).size,
      duties: (school.duties ?? []).filter((d) => d.teacherId === t.id).length,
      covered: covers.filter((c) => c.kind === 'substitute' && c.teacherId === t.id).reduce((sum, c) => sum + length(c), 0),
      missed: covers.filter((c) => c.kind === 'substitute' && c.absentTeacherId === t.id).reduce((sum, c) => sum + length(c), 0),
    };
  });
}
