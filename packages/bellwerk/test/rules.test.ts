import { describe, expect, it } from 'vitest';
import { checkPlan, describeRule, listRules, locales, registerRule, type Placement, type RuleInstance } from '../src/index.js';
import { at, tiny } from './helpers.js';

/** Each rule with a plan that breaks it and one that keeps it. A new rule needs an entry here. */
const CASES: Record<string, { params?: RuleInstance['params']; bad: [number, number][]; good: [number, number][]; amount: number; second?: boolean }> = {
  'teacher.maxPerDay': { params: { max: 2 }, bad: [[0, 0], [0, 1], [0, 2]], good: [[0, 0], [0, 1], [1, 2]], amount: 1 },
  'teacher.minPerDay': { params: { min: 2 }, bad: [[0, 0], [0, 1], [1, 0]], good: [[0, 0], [0, 1], [0, 2]], amount: 1 },
  'teacher.maxInARow': { params: { max: 2 }, bad: [[0, 0], [0, 1], [0, 2]], good: [[0, 0], [0, 1], [0, 3]], amount: 1 },
  'teacher.lunchBreak': { params: { from: 1, to: 2, length: 1 }, bad: [[0, 0], [0, 1], [0, 2]], good: [[0, 0], [0, 1], [0, 3]], amount: 1 },
  'teacher.avoidTimes': { params: { slots: [[0, 0]] }, bad: [[0, 0], [0, 1], [0, 2]], good: [[0, 1], [0, 2], [0, 3]], amount: 1 },
  'teacher.maxGaps': { params: { max: 1 }, bad: [[0, 0], [0, 2], [0, 4]], good: [[0, 0], [0, 2], [0, 3]], amount: 1 },
  'teacher.maxDays': { params: { max: 2 }, bad: [[0, 0], [1, 0], [2, 0]], good: [[0, 0], [1, 0], [1, 1]], amount: 1.25 },
  'class.maxPerDay': { params: { max: 2 }, bad: [[0, 0], [0, 1], [0, 2]], good: [[0, 0], [0, 1], [1, 2]], amount: 1 },
  'class.minPerDay': { params: { min: 2 }, bad: [[0, 0], [0, 1], [1, 0]], good: [[0, 0], [0, 1], [0, 2]], amount: 1 },
  'class.maxInARow': { params: { max: 2 }, bad: [[0, 0], [0, 1], [0, 2]], good: [[0, 0], [0, 1], [0, 3]], amount: 1 },
  'class.lunchBreak': { params: { from: 1, to: 2, length: 1 }, bad: [[0, 0], [0, 1], [0, 2]], good: [[0, 0], [0, 1], [0, 3]], amount: 1 },
  'class.avoidTimes': { params: { slots: [[0, 0]] }, bad: [[0, 0], [0, 1], [0, 2]], good: [[0, 1], [0, 2], [0, 3]], amount: 1 },
  'class.noGaps': { bad: [[0, 0], [0, 1], [0, 3]], good: [[0, 0], [0, 1], [0, 2]], amount: 1 },
  'class.startBy': { params: { period: 0, lateDays: 0 }, bad: [[0, 1], [0, 2], [1, 0]], good: [[0, 0], [0, 2], [1, 0]], amount: 1.1 },
  'class.endBy': { params: { period: 2, lateDays: 0 }, bad: [[0, 1], [0, 3], [1, 0]], good: [[0, 0], [0, 2], [1, 0]], amount: 1.1 },
  'lesson.spread': { bad: [[0, 0], [0, 1], [1, 0]], good: [[0, 0], [1, 1], [2, 0]], amount: 1 },
  'lesson.onlyAt': { params: { slots: [[0, 0], [0, 1], [0, 2]] }, bad: [[0, 0], [0, 1], [0, 3]], good: [[0, 0], [0, 1], [0, 2]], amount: 1 },
  'lesson.between': { params: { from: 0, to: 2 }, bad: [[0, 0], [0, 1], [0, 4]], good: [[0, 0], [0, 1], [0, 2]], amount: 2 },
  'lesson.sameRoom': { bad: [[0, 0], [0, 1], [0, 2]], good: [], amount: 1 },
  'lessons.sameTime': { second: true, bad: [[0, 0], [0, 1]], good: [[0, 0], [0, 0]], amount: 1 },
  'lessons.notAtSameTime': { second: true, bad: [[0, 0], [0, 0]], good: [[0, 0], [0, 1]], amount: 1 },
  'lessons.notOnSameDay': { second: true, bad: [[0, 0], [0, 3]], good: [[0, 0], [1, 0]], amount: 1 },
  'lessons.backToBack': { second: true, bad: [[0, 0], [0, 2]], good: [[0, 0], [0, 1]], amount: 1 },
};

describe('rules', () => {
  it.each(listRules().map((r) => r.type))('%s counts what is broken and says where', (type) => {
    const c = CASES[type];
    if (!c) throw new Error(`Add a case for ${type} to rules.test.ts`);
    const rule: RuleInstance = { id: 'x', type, required: true, ...(c.params ? { params: c.params } : {}), ...(c.second ? { on: { lessonIds: ['l1', 'l2'] } } : {}) };
    const school = c.second
      ? tiny([{}, { teacherIds: ['t2'], audience: [{ classId: 'b' }] }], [rule])
      : tiny([{ blocks: [1, 1, 1], roomIds: ['r1', 'r2'] }], [rule]);
    const place = (slots: [number, number][], rooms: string[]): Placement[] => slots.map(([d, p], i) => (c.second ? at(`l${i + 1}`, d, p) : at('l1', d, p, i, rooms[i])));

    const bad = checkPlan({ ...school, plan: place(c.bad, ['r1', 'r1', 'r2']) });
    expect(bad.score.required).toBeCloseTo(c.amount, 5);
    expect(bad.broken[0]!.slots.length).toBeGreaterThan(0);
    const good = checkPlan({ ...school, plan: place(c.good.length ? c.good : c.bad, ['r1', 'r1', 'r1']) });
    expect(good.broken).toEqual([]);
  });

  it('has a title and a text for every rule in every language', () => {
    const school = tiny();
    for (const [language, m] of Object.entries(locales))
      for (const r of listRules()) {
        expect(m.rules[r.type], `${r.type} in ${language}`).toBeDefined();
        expect(describeRule(school, { id: 'x', type: r.type }, m)).not.toMatch(/[{}]|undefined/);
      }
  });

  it('does not count blocked times as gaps', () => {
    const school = tiny([{ blocks: [1, 1] }], [{ id: 'g', type: 'class.noGaps', required: true }]);
    school.classes[0]!.blocked = [[0, 1]];
    school.plan = [at('l1', 0, 0, 0), at('l1', 0, 2, 1)];
    expect(checkPlan(school).score.required).toBe(0);
  });

  it('applies a rule only to its targets and skips disabled rules', () => {
    const rule: RuleInstance = { id: 'g', type: 'teacher.maxGaps', required: true, params: { max: 0 }, on: { teacherIds: ['t2'] } };
    const school = tiny([{ blocks: [1, 1] }], [rule]);
    school.plan = [at('l1', 0, 0, 0), at('l1', 0, 2, 1)];
    expect(checkPlan(school).broken).toEqual([]);
    rule.on = { teacherIds: ['t1'] };
    expect(checkPlan(school).broken).toHaveLength(1);
    rule.disabled = true;
    expect(checkPlan(school).broken).toEqual([]);
  });

  it('refuses two rules with one name', () => {
    expect(() => registerRule(listRules()[0]!)).toThrow(/already/);
  });
});
