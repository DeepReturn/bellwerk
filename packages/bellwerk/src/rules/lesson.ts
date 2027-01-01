import { lessonRule, type LessonRule } from './types.js';

/** Scratch space for rules that count by time, so that checking large groups of lessons stays fast. Each rule clears what it uses. */
const tally: number[] = [];

export const lessonRules: LessonRule<any>[] = [
  lessonRule({
    type: 'lesson.spread',
    scope: 'lesson',
    params: { days: { kind: 'number', default: 1, min: 1, max: 6 } },
    check(view, { days }, report) {
      let bad = 0;
      for (let i = 0; i < view.size; i++) {
        if (!view.placed(i)) continue;
        for (let j = i + 1; j < view.size; j++) {
          if (!view.placed(j)) continue;
          const missing = days - Math.abs(view.day(i) - view.day(j));
          if (missing > 0) {
            bad += missing;
            report?.([view.at(i), view.at(j)], missing);
          }
        }
      }
      return bad;
    },
  }),
  lessonRule({
    type: 'lesson.onlyAt',
    scope: 'lesson',
    params: { slots: { kind: 'slots', default: [] } },
    check(view, { slots }, report) {
      let bad = 0;
      for (let i = 0; i < view.size; i++) {
        if (!view.placed(i)) continue;
        for (let k = 0; k < view.length(i); k++) {
          let ok = false;
          for (const s of slots) if (s[0] === view.day(i) && s[1] === view.period(i) + k) ok = true;
          if (!ok) {
            bad++;
            report?.([[view.day(i), view.period(i) + k]]);
          }
        }
      }
      return bad;
    },
  }),
  lessonRule({
    type: 'lesson.between',
    scope: 'lesson',
    params: { from: { kind: 'period', default: 0 }, to: { kind: 'period', default: 3 } },
    check(view, { from, to }, report) {
      let bad = 0;
      for (let i = 0; i < view.size; i++) {
        if (!view.placed(i)) continue;
        const p = view.period(i);
        const off = Math.max(0, from - p) + Math.max(0, p + view.length(i) - 1 - to);
        if (off) {
          bad += off;
          report?.([view.at(i)], off);
        }
      }
      return bad;
    },
  }),
  lessonRule({
    type: 'lesson.sameRoom',
    scope: 'lesson',
    params: { max: { kind: 'number', default: 1, min: 1, max: 6 } },
    check(view, { max }, report) {
      let rooms = 0;
      for (let i = 0; i < view.size; i++) {
        if (!view.placed(i) || view.room(i) < 0) continue;
        let known = false;
        for (let j = 0; j < i; j++) if (view.placed(j) && view.room(j) === view.room(i)) known = true;
        if (known) continue;
        rooms++;
        if (rooms > max) report?.([view.at(i)]);
      }
      return Math.max(0, rooms - max);
    },
  }),
  lessonRule({
    type: 'lesson.endsDay',
    scope: 'lesson',
    watchesStudents: true,
    params: {},
    check(view, _params, report) {
      let bad = 0;
      for (let i = 0; i < view.size; i++) {
        const after = view.placed(i) ? view.periodsAfter(i) : 0;
        if (after <= 0) continue;
        bad += 1 + (after - 1) * 0.1;
        report?.([view.at(i)], 1 + (after - 1) * 0.1);
      }
      return bad;
    },
  }),
  lessonRule({
    type: 'lessons.sameTime',
    scope: 'lessons',
    required: true,
    params: {},
    check(view, _params, report) {
      // Compares block 1 with block 1, block 2 with block 2, and so on.
      let bad = 0;
      for (let i = 0; i < view.size; i++) {
        if (!view.placed(i)) continue;
        for (let j = i + 1; j < view.size; j++) {
          if (!view.placed(j) || view.block(j) !== view.block(i) || view.lesson(j) === view.lesson(i)) continue;
          if (view.slot(i) !== view.slot(j)) {
            bad++;
            report?.([view.at(i), view.at(j)]);
          }
          break;
        }
      }
      return bad;
    },
  }),
  lessonRule({
    type: 'lessons.notAtSameTime',
    scope: 'lessons',
    params: {},
    check(view, _params, report) {
      let bad = 0;
      for (let i = 0; i < view.size; i++) {
        if (!view.placed(i)) continue;
        for (let j = i + 1; j < view.size; j++) {
          if (!view.placed(j) || view.day(i) !== view.day(j) || !view.sameWeek(i, j)) continue;
          const overlap =
            Math.min(view.period(i) + view.length(i), view.period(j) + view.length(j)) - Math.max(view.period(i), view.period(j));
          if (overlap > 0) {
            bad += overlap;
            report?.([view.at(i), view.at(j)], overlap);
          }
        }
      }
      return bad;
    },
  }),
  lessonRule({
    type: 'lessons.notOnSameDay',
    scope: 'lessons',
    params: { days: { kind: 'number', default: 1, min: 1, max: 6 } },
    check(view, { days }, report) {
      let bad = 0;
      for (let i = 0; i < view.size; i++) {
        if (!view.placed(i)) continue;
        for (let j = i + 1; j < view.size; j++) {
          if (!view.placed(j) || view.lesson(j) === view.lesson(i) || !view.sameWeek(i, j)) continue;
          const missing = days - Math.abs(view.day(i) - view.day(j));
          if (missing > 0) {
            bad += missing;
            report?.([view.at(i), view.at(j)], missing);
          }
        }
      }
      return bad;
    },
  }),
  lessonRule({
    type: 'lessons.backToBack',
    scope: 'lessons',
    params: {},
    check(view, _params, report) {
      // Block 1 of the second lesson follows block 1 of the first, and so on.
      let bad = 0;
      for (let i = 0; i < view.size; i++) {
        if (!view.placed(i)) continue;
        for (let j = i + 1; j < view.size; j++) {
          if (view.lesson(j) === view.lesson(i) || view.block(j) !== view.block(i)) continue;
          if (view.placed(j) && (view.day(i) !== view.day(j) || view.period(j) !== view.period(i) + view.length(i))) {
            bad++;
            report?.([view.at(i), view.at(j)]);
          }
          break;
        }
      }
      return bad;
    },
  }),
  lessonRule({
    type: 'lessons.adjacent',
    scope: 'lessons',
    params: {},
    check(view, _params, report) {
      // Block 1 of all lessons in one unbroken row, block 2 in another, and so on.
      let bad = 0;
      for (let i = 0; i < view.size; i++) {
        if (!view.placed(i)) continue;
        let known = false;
        for (let j = 0; j < i; j++) if (view.block(j) === view.block(i) && view.placed(j)) known = true;
        if (known) continue;
        let from = view.period(i);
        let to = from + view.length(i);
        let sum = view.length(i);
        for (let j = i + 1; j < view.size; j++) {
          if (!view.placed(j) || view.block(j) !== view.block(i)) continue;
          if (view.day(j) !== view.day(i)) {
            bad += 2;
            report?.([view.at(i), view.at(j)], 2);
            continue;
          }
          from = Math.min(from, view.period(j));
          to = Math.max(to, view.period(j) + view.length(j));
          sum += view.length(j);
        }
        // A whole day apart is worse than a gap, so that the planner gets there step by step.
        const gap = Math.min(1.5, Math.max(0, to - from - sum) * 0.5);
        if (gap) {
          bad += gap;
          report?.([[view.day(i), from], [view.day(i), to - 1]], gap);
        }
      }
      return bad;
    },
  }),
  lessonRule({
    type: 'lessons.sameDay',
    scope: 'lessons',
    params: {},
    check(view, _params, report) {
      // Compares block 1 with block 1, block 2 with block 2, and so on.
      let bad = 0;
      for (let i = 0; i < view.size; i++) {
        if (!view.placed(i)) continue;
        for (let j = i + 1; j < view.size; j++) {
          if (!view.placed(j) || view.block(j) !== view.block(i) || view.lesson(j) === view.lesson(i)) continue;
          if (view.day(i) !== view.day(j)) {
            bad++;
            report?.([view.at(i), view.at(j)]);
          }
          break;
        }
      }
      return bad;
    },
  }),
  lessonRule({
    type: 'lessons.maxAtOnce',
    scope: 'lessons',
    params: { max: { kind: 'number', default: 1, min: 1, max: 50 } },
    check(view, { max }, report) {
      let bad = 0;
      for (let week = 0; week < view.weeks; week++) {
        for (let i = 0; i < view.size; i++) if (view.placed(i)) for (let k = 0; k < view.length(i); k++) tally[view.slot(i) + k] = 0;
        for (let i = 0; i < view.size; i++) {
          if (!view.placed(i) || !view.inWeek(i, week)) continue;
          for (let k = 0; k < view.length(i); k++) {
            const n = (tally[view.slot(i) + k] = tally[view.slot(i) + k]! + 1);
            if (n > max) {
              bad += 1 / view.weeks;
              report?.([[view.day(i), view.period(i) + k]]);
            }
          }
        }
      }
      return bad;
    },
  }),
  lessonRule({
    type: 'lessons.maxAtTimes',
    scope: 'lessons',
    params: { max: { kind: 'number', default: 1, min: 0, max: 60 }, slots: { kind: 'slots', default: [] } },
    check(view, { max, slots }, report) {
      let used = 0;
      for (const [d, p] of slots) tally[d * view.periods + p] = 0;
      for (let i = 0; i < view.size; i++) if (view.placed(i)) for (let k = 0; k < view.length(i); k++) tally[view.slot(i) + k] = 1;
      for (const slot of slots) {
        const at = slot[0] * view.periods + slot[1];
        if (!tally[at]) continue;
        // Counts once even if a time is listed twice.
        tally[at] = 0;
        used++;
        if (used > max) report?.([slot]);
      }
      return Math.max(0, used - max);
    },
  }),
];
