import { personRule, type PersonRule } from './types.js';

const amount = (def: number, max: number, min = 0) => ({ kind: 'number' as const, default: def, min, max });

/** These rules make sense for teachers and for classes, so each one is written once. */
const forBoth = (scope: 'teacher' | 'class'): PersonRule<any>[] => [
  personRule({
    type: `${scope}.maxPerDay`,
    scope,
    params: { max: amount(scope === 'teacher' ? 6 : 8, 16, 1) },
    check(view, { max }, report) {
      let bad = 0;
      for (let d = 0; d < view.days; d++) {
        const over = view.count(d) - max;
        if (over > 0) {
          bad += over;
          report?.(view.busySlots(d), over);
        }
      }
      return bad;
    },
  }),
  personRule({
    type: `${scope}.minPerDay`,
    scope,
    params: { min: amount(2, 10, 1) },
    check(view, { min }, report) {
      let bad = 0;
      for (let d = 0; d < view.days; d++) {
        const n = view.count(d);
        if (n > 0 && n < min) {
          bad += min - n;
          report?.(view.busySlots(d), min - n);
        }
      }
      return bad;
    },
  }),
  personRule({
    type: `${scope}.maxInARow`,
    scope,
    params: { max: amount(4, 12, 1) },
    check(view, { max }, report) {
      let bad = 0;
      for (let d = 0; d < view.days; d++) {
        if (view.count(d) <= max) continue;
        let run = 0;
        for (let p = view.first(d); p <= view.last(d); p++) {
          run = view.busy(d, p) ? run + 1 : 0;
          if (run > max) {
            bad++;
            report?.([[d, p]]);
          }
        }
      }
      return bad;
    },
  }),
  personRule({
    type: `${scope}.lunchBreak`,
    scope,
    params: { from: { kind: 'period', default: 4 }, to: { kind: 'period', default: 6 }, length: amount(1, 4, 1) },
    check(view, { from, to, length }, report) {
      let bad = 0;
      for (let d = 0; d < view.days; d++) {
        // Someone who is finished before, or starts after, needs no break.
        if (view.first(d) < 0 || view.first(d) > to || view.last(d) < from) continue;
        let best = 0;
        let run = 0;
        for (let p = from; p <= to; p++) {
          run = view.busy(d, p) ? 0 : run + 1;
          if (run > best) best = run;
        }
        if (best < length) {
          bad += length - best;
          if (report) report(view.busySlots(d).filter(([, p]) => p >= from && p <= to), length - best);
        }
      }
      return bad;
    },
  }),
  personRule({
    type: `${scope}.avoidTimes`,
    scope,
    params: { slots: { kind: 'slots', default: [] } },
    check(view, { slots }, report) {
      let bad = 0;
      for (const slot of slots)
        if (view.busy(slot[0], slot[1])) {
          bad++;
          report?.([slot]);
        }
      return bad;
    },
  }),
];

export const personRules: PersonRule<any>[] = [
  ...forBoth('teacher'),
  ...forBoth('class'),
  personRule({
    type: 'teacher.maxGaps',
    scope: 'teacher',
    params: { max: amount(2, 20) },
    check(view, { max }, report) {
      let gaps = 0;
      for (let d = 0; d < view.days; d++) gaps += view.gaps(d);
      const over = Math.max(0, gaps - max);
      if (over && report) report(Array.from({ length: view.days }, (_, d) => view.gapSlots(d)).flat(), over);
      return over;
    },
  }),
  personRule({
    type: 'teacher.maxGapsPerDay',
    scope: 'teacher',
    params: { max: amount(1, 10) },
    check(view, { max }, report) {
      let bad = 0;
      for (let d = 0; d < view.days; d++) {
        const over = view.gaps(d) - max;
        if (over > 0) {
          bad += over;
          report?.(view.gapSlots(d), over);
        }
      }
      return bad;
    },
  }),
  personRule({
    type: 'teacher.maxDays',
    scope: 'teacher',
    params: { max: amount(4, 7, 1) },
    check(view, { max }, report) {
      let used = 0;
      for (let d = 0; d < view.days; d++) if (view.count(d)) used++;
      const over = used - max;
      if (over <= 0) return 0;
      // The size of the smallest days shows the planner how close it is to freeing them.
      let extra = 0;
      let size = 0;
      let taken = 0;
      while (taken < over) {
        size++;
        for (let d = 0; d < view.days && taken < over; d++)
          if (view.count(d) === size) {
            taken++;
            extra += size;
            report?.(view.busySlots(d));
          }
      }
      return over + extra * 0.25;
    },
  }),
  personRule({
    type: 'teacher.minDays',
    scope: 'teacher',
    params: { min: amount(3, 7, 1) },
    check(view, { min }, report) {
      let used = 0;
      for (let d = 0; d < view.days; d++) if (view.count(d)) used++;
      const missing = Math.max(0, min - used);
      if (missing && report) report(Array.from({ length: view.days }, (_, d) => view.busySlots(d)).flat(), missing);
      return missing;
    },
  }),
  personRule({
    type: 'teacher.maxAfternoons',
    scope: 'teacher',
    params: { from: { kind: 'period', default: 5 }, max: amount(3, 7) },
    check(view, { from, max }, report) {
      let used = 0;
      let lessons = 0;
      for (let d = 0; d < view.days; d++) {
        if (view.last(d) < from) continue;
        used++;
        for (let p = from; p <= view.last(d); p++) if (view.busy(d, p)) lessons++;
      }
      const over = used - max;
      if (over <= 0) return 0;
      if (report) for (let d = 0; d < view.days; d++) if (view.last(d) >= from) report(view.busySlots(d).filter(([, p]) => p >= from));
      // Fewer lessons in the afternoons bring the planner closer to a free one.
      return over + (lessons - max) * 0.1;
    },
  }),
  personRule({
    type: 'class.noGaps',
    scope: 'class',
    required: true,
    params: { max: amount(0, 10) },
    check(view, { max }, report) {
      let gaps = 0;
      for (let d = 0; d < view.days; d++) gaps += view.gaps(d);
      const over = Math.max(0, gaps - max);
      if (over && report) report(Array.from({ length: view.days }, (_, d) => view.gapSlots(d)).flat(), over);
      return over;
    },
  }),
  personRule({
    type: 'class.startBy',
    scope: 'class',
    params: { period: { kind: 'period', default: 0 }, lateDays: amount(0, 7) },
    check(view, { period, lateDays }, report) {
      let late = 0;
      let distance = 0;
      for (let d = 0; d < view.days; d++)
        if (view.idleBefore(d) > period) {
          late++;
          distance += view.idleBefore(d) - period;
        }
      if (late <= lateDays) return 0;
      if (report) for (let d = 0; d < view.days; d++) if (view.idleBefore(d) > period) report([[d, view.first(d)]]);
      return late - lateDays + distance * 0.1;
    },
  }),
  personRule({
    type: 'class.endBy',
    scope: 'class',
    params: { period: { kind: 'period', default: 5 }, lateDays: amount(1, 7) },
    check(view, { period, lateDays }, report) {
      let late = 0;
      let distance = 0;
      for (let d = 0; d < view.days; d++)
        if (view.last(d) > period) {
          late++;
          distance += view.last(d) - period;
        }
      if (late <= lateDays) return 0;
      if (report) for (let d = 0; d < view.days; d++) if (view.last(d) > period) report([[d, view.last(d)]]);
      return late - lateDays + distance * 0.1;
    },
  }),
];
