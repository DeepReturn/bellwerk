import { emptySchool, type Lesson, type RuleInstance, type School } from '../src/index.js';

/** A tiny school: classes a and b, teachers t1 to t3, rooms r1 and r2. */
export function tiny(lessons: Partial<Lesson>[] = [], rules: RuleInstance[] = [], days = 5, periods = 6): School {
  const s = emptySchool('Tiny');
  s.days = s.days.slice(0, days);
  s.periods = Array.from({ length: periods }, (_, i) => ({ name: String(i + 1) }));
  s.subjects = ['ma', 'de', 'fr', 'la'].map((id) => ({ id, name: id.toUpperCase() }));
  s.teachers = ['t1', 't2', 't3'].map((id) => ({ id, name: `Teacher ${id}` }));
  s.classes = ['a', 'b'].map((id) => ({
    id,
    name: id.toUpperCase(),
    groups: [
      { id: 'fr', name: 'French', division: 'language' },
      { id: 'la', name: 'Latin', division: 'language' },
      { id: 'boys', name: 'Boys', division: 'sports' },
      { id: 'girls', name: 'Girls', division: 'sports' },
    ],
  }));
  s.rooms = ['r1', 'r2'].map((id) => ({ id, name: id.toUpperCase() }));
  s.lessons = lessons.map((l, i) => ({ id: `l${i + 1}`, subjectId: 'ma', teacherIds: ['t1'], audience: [{ classId: 'a' }], blocks: [1], ...l }));
  s.rules = rules;
  return s;
}
export const at = (lessonId: string, day: number, period: number, block = 0, roomId?: string) => ({ lessonId, block, day, period, ...(roomId ? { roomId } : {}) });
