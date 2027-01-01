import type { State } from '../state.js';
import type { Slot } from '../model.js';

/** Tells the user where a rule is broken. Only passed when messages are wanted, never while planning. */
export type Report = (slots: Slot[], amount?: number) => void;

export interface NumberParam {
  kind: 'number';
  default: number;
  min: number;
  max: number;
}
export interface PeriodParam {
  kind: 'period';
  /** Counted from 0. Negative counts from the end of the day. */
  default: number;
}
export interface SlotsParam {
  kind: 'slots';
  default: Slot[];
}
export type ParamSpec = NumberParam | PeriodParam | SlotsParam;
export type ParamSpecs = Record<string, ParamSpec>;
export type ParamValues<P extends ParamSpecs> = { [K in keyof P]: P[K] extends SlotsParam ? Slot[] : number };

/** The week of one teacher, or of students who share all their lessons. */
export class PersonView {
  readonly days: number;
  readonly periods: number;
  constructor(
    private readonly state: State,
    readonly resource: number,
  ) {
    this.days = state.c.days;
    this.periods = state.c.periods;
  }
  busy(day: number, period: number): boolean {
    return this.state.busy[this.resource * this.state.c.slots + day * this.periods + period] !== 0;
  }
  /** Lessons on a day, counted in periods. */
  count(day: number): number {
    return this.state.dayCount(this.resource, day);
  }
  /** First and last busy period of a day, -1 on a free day. */
  first(day: number): number {
    return this.state.dayFirst(this.resource, day);
  }
  last(day: number): number {
    return this.state.dayLast(this.resource, day);
  }
  blocked(day: number, period: number): boolean {
    return this.state.c.blocked[this.resource * this.state.c.slots + day * this.periods + period] !== 0;
  }
  /** Free periods between two lessons on a day. Blocked times don't count. */
  gaps(day: number): number {
    return this.state.dayGaps(this.resource, day);
  }
  /** Free periods before the first lesson of a day. Blocked times don't count. */
  idleBefore(day: number): number {
    return this.state.dayIdle(this.resource, day);
  }
  gapSlots(day: number): Slot[] {
    const out: Slot[] = [];
    for (let p = this.first(day); p >= 0 && p <= this.last(day); p++) if (!this.busy(day, p) && !this.blocked(day, p)) out.push([day, p]);
    return out;
  }
  busySlots(day: number): Slot[] {
    const out: Slot[] = [];
    for (let p = 0; p < this.periods; p++) if (this.busy(day, p)) out.push([day, p]);
    return out;
  }
}

/** The weekly blocks of one lesson, or of several lessons in a row. */
export class LessonView {
  readonly size: number;
  constructor(
    private readonly state: State,
    /** Part indexes and lesson indexes, in lesson order. */
    private readonly items: { part: number; activity: number; lesson: number; block: number; length: number }[],
  ) {
    this.size = items.length;
  }
  placed(i: number): boolean {
    return this.state.start[this.items[i]!.activity]! >= 0;
  }
  day(i: number): number {
    return Math.floor(this.state.start[this.items[i]!.activity]! / this.state.c.periods);
  }
  period(i: number): number {
    return this.state.start[this.items[i]!.activity]! % this.state.c.periods;
  }
  slot(i: number): number {
    return this.state.start[this.items[i]!.activity]!;
  }
  /** Number that identifies the room, -1 for none. */
  room(i: number): number {
    return this.state.room[this.items[i]!.part]!;
  }
  length(i: number): number {
    return this.items[i]!.length;
  }
  lesson(i: number): number {
    return this.items[i]!.lesson;
  }
  /** 0 for the first block of a lesson that the rule looks at, 1 for the second, and so on. */
  block(i: number): number {
    return this.items[i]!.block;
  }
  /** From the end of this block to the end of the students' last lesson that day, in periods. */
  periodsAfter(i: number): number {
    const { part, length } = this.items[i]!;
    const end = this.period(i) + length - 1;
    let after = 0;
    for (const r of this.state.c.parts[part]!.part.students) after = Math.max(after, this.state.dayLast(r, this.day(i)) - end);
    return after;
  }
  /** False for a lesson of A weeks and one of B weeks, which never meet. */
  sameWeek(i: number, j: number): boolean {
    return (this.inWeek(i, 0) && this.inWeek(j, 0)) || (this.inWeek(i, 1) && this.inWeek(j, 1));
  }
  /** Whether it takes place in A weeks (0) or B weeks (1). Without such weeks everything counts as 0. */
  inWeek(i: number, week: number): boolean {
    return this.state.c.activities[this.items[i]!.activity]!.weeks.includes(week);
  }
  get weeks(): number {
    return this.state.c.weeks;
  }
  at(i: number): Slot {
    return [this.day(i), this.period(i)];
  }
  get periods(): number {
    return this.state.c.periods;
  }
}

interface RuleBase<P extends ParamSpecs> {
  /** Unique name, "<who>.<what>". */
  type: string;
  params: P;
  /** Suggested when a user adds the rule. */
  required?: boolean;
}

/** A rule about the week of a teacher, or of the students of a class. */
export interface PersonRule<P extends ParamSpecs = ParamSpecs> extends RuleBase<P> {
  scope: 'teacher' | 'class';
  /**
   * Returns how badly the rule is broken: 0 when it is kept, otherwise a count.
   * It runs millions of times during planning, so don't create objects unless
   * `report` is given.
   */
  check(view: PersonView, params: ParamValues<P>, report?: Report): number;
}

/**
 * A rule about lessons. With scope "lesson" it is checked for each lesson on
 * its own, with scope "lessons" once for all selected lessons together.
 */
export interface LessonRule<P extends ParamSpecs = ParamSpecs> extends RuleBase<P> {
  scope: 'lesson' | 'lessons';
  /** Set when the rule asks for `periodsAfter`, so that it is checked again whenever these students' day changes. */
  watchesStudents?: boolean;
  check(view: LessonView, params: ParamValues<P>, report?: Report): number;
}

export type Rule = PersonRule<any> | LessonRule<any>;

export const personRule = <P extends ParamSpecs>(rule: PersonRule<P>): PersonRule<P> => rule;
export const lessonRule = <P extends ParamSpecs>(rule: LessonRule<P>): LessonRule<P> => rule;
