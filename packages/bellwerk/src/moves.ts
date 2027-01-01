import { compile } from './compile.js';
import { buildEvaluators, REQUIRED_FACTOR } from './evaluate.js';
import { roomsFor, type Placement, type School } from './model.js';
import { State } from './state.js';

/** What would happen if a lesson block started at this time. */
export interface MoveOption {
  day: number;
  period: number;
  /** Lessons that are in the way. */
  clashes: string[];
  /** Someone who has to be there is blocked, or a break is in between. */
  impossible: boolean;
  /** No suitable room is free. */
  noRoom: boolean;
  /** Change in penalty points compared to now. Negative is better. */
  required: number;
  wishes: number;
  /** Room for each lesson that moves along, by lesson id. */
  rooms: Record<string, string | undefined>;
  /** Block of each lesson that moves along. */
  blocks: Record<string, number>;
}

/**
 * Looks at every possible start for one lesson block. Lessons that a required
 * "same time" rule ties to it move along.
 */
export function moveOptions(school: School, lessonId: string, block: number): MoveOption[] {
  const loose: School = { ...school, plan: school.plan.map(({ locked: _, ...p }) => p) };
  const c = compile(loose);
  const li = school.lessons.findIndex((l) => l.id === lessonId);
  const index = c.activityOf[li]?.[block];
  if (index === undefined) return [];
  const a = c.activities[index]!;
  // The block of a lesson tied to this one can have another number.
  const blocks = Object.fromEntries(a.parts.map((p) => [school.lessons[p.lesson]!.id, p.block]));
  const moves = (p: Placement): boolean => blocks[p.lessonId] === p.block;

  const state = new State(c);
  const others = loose.plan.filter((p) => !moves(p));
  state.loadPlan(others);
  const evaluators = buildEvaluators(c, state);
  const mine = evaluators.ofActivity[index]!;
  const sum = (): { required: number; wishes: number } => {
    let required = 0;
    let wishes = 0;
    for (const e of mine) {
      const ev = evaluators.list[e]!;
      const v = ev.run() * ev.factor;
      if (ev.instance.required) required += v / REQUIRED_FACTOR;
      else wishes += v;
    }
    return { required, wishes };
  };

  const roomOffset = c.resources.length / c.weeks - school.rooms.length;
  const current = new Map(school.plan.filter(moves).map((p) => [p.lessonId, p]));
  const starts = new Set(a.physicalStarts);
  const place = (s: number): MoveOption => {
    const clashes = new Set<string>();
    for (const r of a.resources)
      for (let k = 0; k < a.length; k++) {
        const other = state.busy[r * c.slots + s + k]! - 1;
        if (other >= 0) for (const p of c.activities[other]!.parts) clashes.add(school.lessons[p.lesson]!.id);
      }
    const rooms: Record<string, string | undefined> = {};
    const picked: number[] = [];
    let noRoom = false;
    for (const part of a.parts) {
      const id = school.lessons[part.lesson]!.id;
      const wanted = current.get(id)?.roomId;
      const order = [...part.rooms].sort((x, y) => Number(school.rooms[y - roomOffset]!.id === wanted) - Number(school.rooms[x - roomOffset]!.id === wanted));
      const free = order.find(
        (room) =>
          !picked.includes(room) &&
          a.weeks.every((w) => {
            for (let k = 0; k < a.length; k++) {
              const cell = (room * c.weeks + w) * c.slots + s + k;
              if (state.busy[cell] || c.blocked[cell]) return false;
            }
            return true;
          }),
      );
      if (free === undefined && part.rooms.length) noRoom = true;
      picked.push(free ?? -1);
      rooms[id] = free === undefined ? undefined : school.rooms[free - roomOffset]!.id;
    }
    state.place(index, s, picked);
    const cost = sum();
    state.remove(index);
    return { day: Math.floor(s / c.periods), period: s % c.periods, clashes: [...clashes], impossible: !starts.has(s), noRoom, ...cost, rooms, blocks };
  };

  const now = current.get(lessonId);
  const base = now ? place(now.day * c.periods + now.period) : sum();
  const round = (n: number): number => Math.round(n * 1000) / 1000;
  const out: MoveOption[] = [];
  for (let s = 0; s < c.slots; s++) {
    if ((s % c.periods) + a.length > c.periods) continue;
    const o = place(s);
    out.push({ ...o, required: round(o.required - base.required), wishes: round(o.wishes - base.wishes) });
  }
  return out;
}

/** Moves a block, and everything tied to it, and returns the new plan. */
export function applyMove(school: School, lessonId: string, block: number, option: MoveOption): Placement[] {
  const moving = Object.keys(option.rooms);
  const blocks = { ...option.blocks, [lessonId]: block };
  const moves = (p: Placement): boolean => blocks[p.lessonId] === p.block;
  const old = new Map(school.plan.filter(moves).map((p) => [p.lessonId, p]));
  const rest = school.plan.filter((p) => !moves(p));
  return [
    ...rest,
    ...moving.map((id): Placement => {
      const lesson = school.lessons.find((l) => l.id === id)!;
      // Better a room that is taken, and shown as a clash, than none.
      const roomId = option.rooms[id] ?? old.get(id)?.roomId ?? roomsFor(lesson, blocks[id]!)[0];
      return { lessonId: id, block: blocks[id]!, day: option.day, period: option.period, ...(roomId ? { roomId } : {}), ...(old.get(id)?.locked ? { locked: true } : {}) };
    }),
  ];
}
