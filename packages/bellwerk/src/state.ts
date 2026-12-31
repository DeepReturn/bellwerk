import type { Compiled } from './compile.js';
import type { Placement } from './model.js';

/** Who is where, when. All planner moves go through `place` and `remove`. */
export class State {
  /** Activity index + 1 for each resource and slot, 0 when free. */
  readonly busy: Int32Array;
  /** Start slot of each activity, -1 when it is not placed. */
  readonly start: Int32Array;
  /** Chosen room (base resource index) of each part, -1 for none. */
  readonly room: Int32Array;

  private readonly count: Int16Array;
  private readonly first: Int16Array;
  private readonly last: Int16Array;
  private readonly holes: Int16Array;
  private readonly idle: Int16Array;
  private readonly stale: Uint8Array;

  constructor(readonly c: Compiled) {
    this.busy = new Int32Array(c.resources.length * c.slots);
    this.start = new Int32Array(c.activities.length).fill(-1);
    this.room = new Int32Array(c.parts.length).fill(-1);
    const cells = c.resources.length * c.days;
    this.count = new Int16Array(cells);
    this.first = new Int16Array(cells).fill(-1);
    this.last = new Int16Array(cells).fill(-1);
    this.holes = new Int16Array(cells);
    this.idle = new Int16Array(cells);
    this.stale = new Uint8Array(cells);
  }

  private fill(resource: number, slot: number, length: number, from: number, to: number): void {
    const at = resource * this.c.slots + slot;
    // Only touching cells that hold `from` keeps a plan with clashes readable.
    for (let k = 0; k < length; k++) if (this.busy[at + k] === from) this.busy[at + k] = to;
    this.stale[resource * this.c.days + Math.floor(slot / this.c.periods)] = 1;
  }

  private occupy(activity: number, slot: number, from: number, to: number): void {
    const a = this.c.activities[activity]!;
    for (const r of a.resources) this.fill(r, slot, a.length, from, to);
    for (let i = 0; i < a.parts.length; i++) {
      const room = this.room[a.firstPart + i]!;
      if (room >= 0) for (const w of a.weeks) this.fill(room * this.c.weeks + w, slot, a.length, from, to);
    }
  }

  place(activity: number, slot: number, rooms: ArrayLike<number>): void {
    const a = this.c.activities[activity]!;
    for (let i = 0; i < a.parts.length; i++) this.room[a.firstPart + i] = rooms[i] ?? -1;
    this.start[activity] = slot;
    this.occupy(activity, slot, 0, activity + 1);
  }

  remove(activity: number): void {
    const slot = this.start[activity]!;
    if (slot < 0) return;
    this.occupy(activity, slot, activity + 1, 0);
    this.start[activity] = -1;
  }

  private refresh(resource: number, day: number): number {
    const cell = resource * this.c.days + day;
    if (this.stale[cell]) {
      const from = resource * this.c.slots + day * this.c.periods;
      let count = 0;
      let first = -1;
      let last = -1;
      let open = 0;
      let holes = 0;
      let idle = 0;
      for (let p = 0; p < this.c.periods; p++)
        if (this.busy[from + p]) {
          count++;
          if (first < 0) {
            first = p;
            idle = open;
          } else holes += open;
          last = p;
          open = 0;
        } else if (!this.c.blocked[from + p]) open++;
      this.holes[cell] = holes;
      this.idle[cell] = idle;
      this.count[cell] = count;
      this.first[cell] = first;
      this.last[cell] = last;
      this.stale[cell] = 0;
    }
    return cell;
  }
  /** Free periods between lessons. Blocked times are no gaps, nobody is waiting then. */
  dayGaps(resource: number, day: number): number {
    return this.holes[this.refresh(resource, day)]!;
  }
  /** Free periods before the first lesson, without blocked times. 0 on a free day. */
  dayIdle(resource: number, day: number): number {
    return this.idle[this.refresh(resource, day)]!;
  }
  dayCount(resource: number, day: number): number {
    return this.count[this.refresh(resource, day)]!;
  }
  dayFirst(resource: number, day: number): number {
    return this.first[this.refresh(resource, day)]!;
  }
  dayLast(resource: number, day: number): number {
    return this.last[this.refresh(resource, day)]!;
  }

  toPlan(): Placement[] {
    const { school, activities, periods } = this.c;
    const roomOffset = this.c.resources.length / this.c.weeks - school.rooms.length;
    const plan: Placement[] = [];
    const locked = new Set(school.plan.filter((p) => p.locked).map((p) => `${p.lessonId}#${p.block}`));
    for (const a of activities) {
      const s = this.start[a.index]!;
      if (s < 0) continue;
      a.parts.forEach((part, i) => {
        const room = this.room[a.firstPart + i]!;
        const lessonId = school.lessons[part.lesson]!.id;
        plan.push({
          lessonId,
          block: part.block,
          day: Math.floor(s / periods),
          period: s % periods,
          ...(room >= 0 ? { roomId: school.rooms[room - roomOffset]!.id } : {}),
          ...(locked.has(`${lessonId}#${part.block}`) ? { locked: true } : {}),
        });
      });
    }
    return plan;
  }

  /** Loads a saved plan. Blocks of one parallel activity that were pulled apart follow the first one. */
  loadPlan(plan: Placement[], only: (p: Placement) => boolean = () => true): void {
    const { school, activityOf, activities, periods } = this.c;
    const lessonIndex = new Map(school.lessons.map((l, i) => [l.id, i]));
    const roomOffset = this.c.resources.length / this.c.weeks - school.rooms.length;
    const roomIndex = new Map(school.rooms.map((r, i) => [r.id, roomOffset + i]));
    const pending = new Map<number, { slot: number; rooms: number[] }>();
    for (const p of plan) {
      if (!only(p)) continue;
      const li = lessonIndex.get(p.lessonId);
      const ai = li === undefined ? undefined : activityOf[li]![p.block];
      if (li === undefined || ai === undefined || ai < 0) continue;
      const a = activities[ai]!;
      const slot = a.lockedStart >= 0 ? a.lockedStart : p.day * periods + p.period;
      let entry = pending.get(ai);
      if (!entry) pending.set(ai, (entry = { slot, rooms: a.parts.map(() => -1) }));
      const part = a.parts.findIndex((x) => x.lesson === li);
      entry.rooms[part] = p.roomId === undefined ? -1 : (roomIndex.get(p.roomId) ?? -1);
    }
    for (const [ai, e] of pending) this.place(ai, e.slot, e.rooms);
  }
}
