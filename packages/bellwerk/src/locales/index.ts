import type { Finding } from '../diagnose.js';
import { audienceLabel, type RuleInstance, type School } from '../model.js';
import { getRule, resolveParams } from '../rules/index.js';
import { de } from './de.js';
import { en, type Messages } from './en.js';
import { fr } from './fr.js';
import { it } from './it.js';

export type { Messages };
export const locales: Record<string, Messages> = { en, de, fr, it };
export const messagesFor = (language: string): Messages => locales[language.slice(0, 2).toLowerCase()] ?? en;

export const fillIn = (text: string, values: Record<string, unknown>): string =>
  text.replace(/\{(\w+)\}/g, (all, key: string) => (values[key] === undefined ? all : String(values[key])));

export const ruleTitle = (type: string, m: Messages = en): string => m.rules[type]?.[0] ?? type;

export function describeRule(school: School, rule: RuleInstance, m: Messages = en): string {
  const def = getRule(rule.type);
  if (!def) return rule.type;
  const params = resolveParams(def, rule.params, school);
  const shown: Record<string, unknown> = { ...params };
  for (const [key, spec] of Object.entries(def.params as Record<string, { kind: string }>))
    if (spec.kind === 'period') shown[key] = school.periods[params[key] as number]?.name;
  return fillIn(m.rules[rule.type]?.[1] ?? rule.type, shown);
}

export function lessonLabel(school: School, lessonId: string): string {
  const l = school.lessons.find((x) => x.id === lessonId);
  if (!l) return lessonId;
  const subject = school.subjects.find((s) => s.id === l.subjectId)?.name ?? l.subjectId;
  const who = l.audience.map((a) => audienceLabel(school, a)).join(', ');
  return who ? `${subject} ${who}` : subject;
}

export function describeFinding(school: School, f: Finding, m: Messages = en): string {
  const nameOf = (id: string): string =>
    [...school.teachers, ...school.classes, ...school.rooms].find((x) => x.id === id)?.name ?? id;
  const lessonList = (ids: string[]): string => ids.map((l) => lessonLabel(school, l)).join(', ');
  switch (f.code) {
    case 'noStart':
      return fillIn(m.findings.noStart, { lesson: lessonLabel(school, f.lessonId) });
    case 'overloaded':
      return fillIn(f.kind === 'teacher' ? m.findings.overloadedTeacher : m.findings.overloadedClass, { ...f, name: nameOf(f.id) });
    case 'pairOverloaded':
      return fillIn(m.findings.pairOverloaded, { ...f, name: nameOf(f.ids[0]), other: nameOf(f.ids[1]) });
    case 'roomsOverloaded':
      return fillIn(m.findings.roomsOverloaded, { ...f, rooms: f.roomIds.map(nameOf).join(', ') });
    case 'notEnoughDays':
      return fillIn(m.findings.notEnoughDays, { ...f, lesson: lessonLabel(school, f.lessonId) });
    case 'dailyLimit':
      return fillIn(m.findings.dailyLimit, { ...f, name: nameOf(f.id) });
    case 'parallelClash':
      return fillIn(m.findings.parallelClash, { name: nameOf(f.id), lessons: lessonList(f.lessonIds) });
    case 'noTime':
      return fillIn(m.findings.noTime, { lessons: lessonList(f.lessonIds) });
    case 'timesOverloaded':
      return fillIn(m.findings.timesOverloaded, { ...f, name: nameOf(f.id), lessons: lessonList(f.lessonIds) });
    case 'weekOverloaded':
    case 'weekMinimum':
      return fillIn(m.findings[f.code], { ...f, name: nameOf(f.id) });
  }
}
