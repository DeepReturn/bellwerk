/**
 * The Bellwerk data model. A school is one plain JSON document, so it can be
 * saved as a file, diffed, and sent to a worker without conversion.
 */

/** [day index, period index], both counted from 0. */
export type Slot = [day: number, period: number];
export type Week = 'A' | 'B';

export interface Day {
  name: string;
  /** ISO weekday, 1 = Monday to 7 = Sunday. Links the week plan to real dates. */
  weekday?: number;
}

export interface Period {
  name: string;
  /** "08:15" */
  start?: string;
  end?: string;
  /** A double lesson may not run across the break after this period. */
  breakAfter?: boolean;
}

export interface Subject {
  id: string;
  name: string;
  short?: string;
  color?: string;
}

export interface Teacher {
  id: string;
  name: string;
  short?: string;
  email?: string;
  /** Subjects this teacher can teach. Used to rank substitutes. */
  subjectIds?: string[];
  /** Periods a week the teacher is employed for. */
  target?: number;
  /** Break duties a week, at most. 0 for none. */
  maxDuties?: number;
  /** Times when the teacher is never available. */
  blocked?: Slot[];
}

export interface Group {
  id: string;
  name: string;
  /**
   * Groups in the same division share no students ("German" and "French" in
   * the division "language"). Groups from different divisions may overlap.
   */
  division?: string;
  /**
   * Explicit student cohorts, for schools whose groups do not follow simple
   * divisions. Two groups overlap when they share a cohort, also across classes.
   */
  cohorts?: string[];
  blocked?: Slot[];
}

export interface SchoolClass {
  id: string;
  name: string;
  short?: string;
  size?: number;
  groups?: Group[];
  blocked?: Slot[];
  homeRoomId?: string;
}

export interface Room {
  id: string;
  name: string;
  short?: string;
  capacity?: number;
  blocked?: Slot[];
}

export interface Audience {
  classId: string;
  /** Leave out for the whole class. */
  groupId?: string;
}

export interface Lesson {
  id: string;
  subjectId: string;
  teacherIds: string[];
  audience: Audience[];
  /** Length of each weekly block in periods. [1, 1, 2] is four periods, one of them a double. */
  blocks: number[];
  /** Any one of these rooms will do, best first. Leave empty when the room does not matter. */
  roomIds?: string[];
  /** Rooms for single blocks where they differ, by block index: the double in the lab, the rest in the classroom. */
  blockRoomIds?: Record<number, string[]>;
  /** Only in A or B weeks. Leave out for every week. */
  week?: Week;
  note?: string;
}

export interface RuleTarget {
  teacherIds?: string[];
  classIds?: string[];
  lessonIds?: string[];
  subjectIds?: string[];
  /** Narrows lesson rules to some blocks of each lesson, by block index. */
  blocks?: number[];
  /** The same for single lessons, by lesson id: `{ "math-8a": [1] }`. Wins over `blocks`. */
  blocksOf?: Record<string, number[]>;
}

/** Block indexes of a lesson that a rule looks at. */
export function targetBlocks(lesson: Lesson, on: RuleTarget | undefined): number[] {
  const only = on?.blocksOf && Object.hasOwn(on.blocksOf, lesson.id) ? on.blocksOf[lesson.id] : on?.blocks;
  return lesson.blocks.map((_, b) => b).filter((b) => !only || only.includes(b));
}

export interface RuleInstance {
  id: string;
  /** Name of a registered rule, such as "teacher.maxGaps". */
  type: string;
  /** Who the rule is for. Leave out for everyone. */
  on?: RuleTarget;
  params?: Record<string, unknown>;
  /** A required rule is kept before any wish. */
  required?: boolean;
  /** How much a wish matters, 1 to 10. Default 5. */
  weight?: number;
  disabled?: boolean;
}

export interface Placement {
  lessonId: string;
  /** Index into lesson.blocks. */
  block: number;
  day: number;
  period: number;
  roomId?: string;
  /** The planner never moves a locked block. */
  locked?: boolean;
}

export type AbsenceKind = 'teacher' | 'class' | 'room';

export interface Absence {
  id: string;
  kind: AbsenceKind;
  refId: string;
  /** ISO dates, inclusive. */
  from: string;
  to: string;
  /** Periods, inclusive: `firstPeriod` counts on the first day only, `lastPeriod` on the last day only. Leave out for whole days. */
  firstPeriod?: number;
  lastPeriod?: number;
  reason?: string;
}

export type CoverKind = 'substitute' | 'cancel' | 'room' | 'selfStudy';

/** What happens to one lesson block on one date. */
export interface Cover {
  date: string;
  lessonId: string;
  block: number;
  kind: CoverKind;
  /** The teacher who is replaced. */
  absentTeacherId?: string;
  teacherId?: string;
  roomId?: string;
  note?: string;
}

/** A place that needs someone on duty during a break. */
export interface DutyPost {
  id: string;
  name: string;
  /** The break follows this period, counted from 0. -1 is the time before the first period. */
  after: number;
  /** Day indexes. Leave out for every day. */
  days?: number[];
  /** How many people are needed. Default 1. */
  people?: number;
}

export interface Duty {
  postId: string;
  day: number;
  teacherId: string;
}

/** Someone takes over a duty on one date. */
export interface DutyCover {
  date: string;
  postId: string;
  absentTeacherId: string;
  teacherId: string;
}

/** Days without school. ISO dates, both inclusive. */
export interface Holiday {
  name: string;
  from: string;
  to: string;
}

export interface School {
  format: 'bellwerk';
  version: 1;
  name: string;
  days: Day[];
  periods: Period[];
  subjects: Subject[];
  teachers: Teacher[];
  classes: SchoolClass[];
  rooms: Room[];
  lessons: Lesson[];
  rules: RuleInstance[];
  plan: Placement[];
  absences?: Absence[];
  covers?: Cover[];
  dutyPosts?: DutyPost[];
  duties?: Duty[];
  dutyCovers?: DutyCover[];
  /** Any date inside an A week. */
  weekAStart?: string;
  /** First and last day of the term, used by the calendar export. */
  termStart?: string;
  termEnd?: string;
  holidays?: Holiday[];
}

export function emptySchool(name = 'New school', weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']): School {
  return {
    format: 'bellwerk',
    version: 1,
    name,
    days: weekdays.slice(0, 5).map((n, i) => ({ name: n, weekday: i + 1 })),
    periods: Array.from({ length: 8 }, (_, i) => ({ name: String(i + 1) })),
    subjects: [],
    teachers: [],
    classes: [],
    rooms: [],
    lessons: [],
    rules: [],
    plan: [],
  };
}

/** Rooms that suit one block of a lesson. */
export const roomsFor = (l: Lesson, block: number): string[] => l.blockRoomIds?.[block] ?? l.roomIds ?? [];

export const byId = <T extends { id: string }>(items: T[]): Map<string, T> =>
  new Map(items.map((i) => [i.id, i]));

export const placementKey = (p: { lessonId: string; block: number }): string => `${p.lessonId}#${p.block}`;

/** Label of a class or one of its groups, such as "7a" or "7a / French". */
export function audienceLabel(school: School, a: Audience): string {
  const c = school.classes.find((x) => x.id === a.classId);
  if (!c) return a.classId;
  const g = a.groupId ? c.groups?.find((x) => x.id === a.groupId) : undefined;
  const base = c.short ?? c.name;
  return g ? `${base} / ${g.name}` : base;
}
