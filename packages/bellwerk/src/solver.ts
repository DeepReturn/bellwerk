import { compile, type Activity, type Compiled } from './compile.js';
import { buildEvaluators, REQUIRED_FACTOR, type EvaluatorSet } from './evaluate.js';
import type { Placement, School } from './model.js';
import { resolveParams } from './rules/index.js';
import { State } from './state.js';

/**
 * The planner.
 *
 * It works in three phases that share the same moves:
 *
 * 1. Fill. Take an unplaced block, put it where it hurts least, and throw out
 *    whatever was in the way. Blocks that keep getting thrown out become more
 *    expensive to displace, so the search leaves dead ends on its own.
 * 2. Repair. Move blocks that take part in a broken required rule. Rules that
 *    stay broken gain weight, so the search is pushed out of plans where every
 *    single move makes things worse. Ends early when nothing required is broken.
 * 3. Improve. Simulated annealing. Move a block that takes part in a broken
 *    rule, find new places for the blocks it pushed out, and keep the result
 *    when it is better or, early on, not much worse.
 */

export interface SolveOptions {
  /** Time budget in milliseconds. Default 20 000. */
  timeMs?: number;
  /** Stop after this many moves instead, for repeatable results. */
  maxMoves?: number;
  /** Same seed and same maxMoves give the same plan. */
  seed?: number;
  /** Start from the plan in the school instead of from scratch. */
  keepPlan?: boolean;
}

export interface Score {
  /** Lesson blocks without a place. */
  unplaced: number;
  /** Penalty points of broken required rules. */
  required: number;
  /** Weighted penalty points of broken wishes. */
  wishes: number;
}

export interface Progress extends Score {
  phase: 'fill' | 'improve' | 'done';
  moves: number;
  /** 0 to 1. */
  progress: number;
}

export interface UnplacedBlock {
  lessonId: string;
  block: number;
  /** Lessons that competed for the same times most often. */
  rivals: string[];
}

export interface Solution extends Score {
  plan: Placement[];
  unplacedBlocks: UnplacedBlock[];
  moves: number;
}

export const compareScore = (a: Score, b: Score): number =>
  a.unplaced - b.unplaced || a.required - b.required || a.wishes - b.wishes;

/** Small, fast, seedable random numbers (mulberry32). */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const UNPLACED_COST = 1000;
/** Start temperatures of the cooling rounds and where each one ends. Found by trying on real school files. */
const HEAT = [30, 10, 5];
const COLD = 0.4;
/**
 * Repair phase. A required rule that stays broken pulls harder and harder, up to
 * TOP, and lets go slowly once it is kept. The same goes for lessons without a place.
 */
const REPAIR = { heat: 4, share: 0.5, every: 400, low: 15, top: 600, grow: 1.15, shrink: 0.98 };
const WANT = { low: 40, top: 1000, grow: 1.15, shrink: 0.99 };
/**
 * While repairing, how often a move weighs every possible time by its real cost instead of a few by their clashes.
 * What one block in the way costs depends on the seed. Some schools need a low price and others a high one, and
 * searches that run side by side then cover both.
 */
const WEIGH = { share: 0.8, times: 100, perClash: [20, 5], noise: 5 };
/** How many blocks a move may push out on top of the ones in its way, and how many times are tried for each. */
const CHAIN = { blocks: 3, tries: 6 };

export class Solver {
  private readonly c: Compiled;
  private readonly state: State;
  private readonly evals: EvaluatorSet;
  private readonly cost: Float64Array;
  private total = 0;
  /** Broken points per evaluator, and what a point counts right now. `total` uses these weights, `real` the ones the user set. */
  private readonly raw: Float64Array;
  private readonly pull: Float64Array;
  private real = 0;
  private readonly rand: () => number;
  private readonly perClash: number;

  private readonly movable: number[];
  /** Evaluators of the "at most so many days" rules, and the period from which a day counts. */
  private readonly dayRules: { e: number; from: number }[];
  private readonly unplaced: number[] = [];
  private readonly unplacedAt: Int32Array;
  private readonly weight: Float64Array;
  private readonly difficulty: Float64Array;
  private readonly rivals = new Map<number, Map<number, number>>();

  private readonly mark: Int32Array;
  private marker = 0;
  /** Results of the last `probe`. */
  private readonly clash: number[] = [];
  private readonly picked: number[] = [];

  private best: { start: Int32Array; room: Int32Array; score: Score };
  /** Set near the end when some blocks still have no place: better a broken rule than a missing lesson. */
  private relaxed = false;
  private phase: Progress['phase'] = 'fill';
  private moves = 0;
  private sinceBest = 0;
  private fewest = Infinity;
  private elapsed = 0;
  private improveFrom = 0;
  private readonly timeMs: number;
  private readonly maxMoves: number;

  constructor(
    readonly school: School,
    options: SolveOptions = {},
  ) {
    this.timeMs = options.maxMoves === undefined ? (options.timeMs ?? 20_000) : Infinity;
    this.maxMoves = options.maxMoves ?? Infinity;
    this.rand = random(options.seed ?? 1);
    this.perClash = WEIGH.perClash[Math.abs(options.seed ?? 1) % 2] ?? 5;
    this.c = compile(school);
    this.state = new State(this.c);
    this.evals = buildEvaluators(this.c, this.state);
    this.cost = new Float64Array(this.evals.list.length);
    this.raw = new Float64Array(this.evals.list.length);
    this.pull = Float64Array.from(this.evals.list, (e) => e.factor);
    this.mark = new Int32Array(this.c.activities.length);
    this.weight = new Float64Array(this.c.activities.length).fill(1);
    this.unplacedAt = new Int32Array(this.c.activities.length).fill(-1);

    const load = new Float64Array(this.c.resources.length);
    for (const a of this.c.activities) for (const r of a.resources) load[r]! += a.length;
    this.difficulty = Float64Array.from(this.c.activities, (a) => {
      const busiest = a.resources.reduce((m, r) => Math.max(m, load[r]!), 0);
      return (busiest * a.length * (1 + 0.2 * a.resources.length)) / Math.max(1, a.starts.length);
    });

    this.state.loadPlan(school.plan, (p) => !!p.locked);
    if (options.keepPlan) this.loadFree(school.plan);
    this.movable = this.c.activities.filter((a) => a.lockedStart < 0 && a.starts.length > 0).map((a) => a.index);
    for (const a of this.c.activities) if (this.state.start[a.index]! < 0) this.park(a.index);
    this.dayRules = this.evals.list.flatMap(({ rule, instance }, e) => {
      if (rule.type === 'teacher.maxDays') return [{ e, from: 0 }];
      return rule.type === 'teacher.maxAfternoons' ? [{ e, from: resolveParams(rule, instance.params, school).from as number }] : [];
    });
    this.recount();
    this.best = { start: this.state.start.slice(), room: this.state.room.slice(), score: this.score() };
  }

  /** Loads the unlocked part of a plan, leaving out blocks that clash. */
  private loadFree(plan: Placement[]): void {
    const want = new State(this.c);
    want.loadPlan(plan, (p) => !p.locked);
    for (const a of this.c.activities) {
      const s = want.start[a.index]!;
      if (s < 0 || this.state.start[a.index]! >= 0 || !a.starts.includes(s)) continue;
      const wanted = a.parts.map((_, i) => want.room[a.firstPart + i]!);
      if (this.probe(a, s, 0, wanted)) this.state.place(a.index, s, this.picked);
    }
  }

  private park(a: number): void {
    this.unplacedAt[a] = this.unplaced.length;
    this.unplaced.push(a);
  }
  private unpark(a: number): void {
    const at = this.unplacedAt[a]!;
    const last = this.unplaced.pop()!;
    if (last !== a) {
      this.unplaced[at] = last;
      this.unplacedAt[last] = at;
    }
    this.unplacedAt[a] = -1;
  }

  /**
   * Finds out what is in the way of putting `a` at `s`, and picks rooms.
   * Returns false when something that can't move is in the way, or more than
   * `limit` blocks. Most of the planning time is spent here.
   */
  private probe(a: Activity, s: number, limit = Infinity, preferred?: number[]): boolean {
    const { busy } = this.state;
    const { slots, weeks, blocked, activities } = this.c;
    const { clash, picked, mark } = this;
    const { length } = a;
    clash.length = 0;
    picked.length = 0;
    const m = ++this.marker;
    mark[a.index] = m;
    for (const r of a.resources) {
      const from = r * slots + s;
      for (let k = 0; k < length; k++) {
        const other = busy[from + k]! - 1;
        if (other < 0 || mark[other] === m) continue;
        if (clash.length >= limit || activities[other]!.lockedStart >= 0) return false;
        mark[other] = m;
        clash.push(other);
      }
    }
    if (!this.relaxed && a.apart.length) {
      const { periods } = this.c;
      const day = Math.floor(s / periods);
      for (const { activity: other, days } of a.apart) {
        const at = this.state.start[other]!;
        if (at < 0 || mark[other] === m) continue;
        if (days ? Math.abs(Math.floor(at / periods) - day) >= days : at >= s + length || at + activities[other]!.length <= s) continue;
        if (clash.length >= limit || activities[other]!.lockedStart >= 0) return false;
        mark[other] = m;
        clash.push(other);
      }
    }
    for (let i = 0; i < a.parts.length; i++) {
      const { rooms } = a.parts[i]!;
      if (!rooms.length) {
        picked.push(-1);
        continue;
      }
      const full = clash.length >= limit;
      const first = preferred && rooms.includes(preferred[i]!) ? preferred[i]! : -1;
      let bestRoom = -1;
      let bestCost = Infinity;
      for (let j = first < 0 ? 0 : -1; j < rooms.length && bestCost > 0; j++) {
        const room = j < 0 ? first : rooms[j]!;
        if (picked.includes(room)) continue;
        let cost = 0;
        search: for (const w of a.weeks) {
          const from = (room * weeks + w) * slots + s;
          for (let k = 0; k < length; k++) {
            const other = busy[from + k]! - 1;
            if (blocked[from + k] || (other >= 0 && activities[other]!.lockedStart >= 0)) {
              cost = Infinity;
              break search;
            }
            if (other < 0 || mark[other] === m) continue;
            cost += this.weight[other]!;
            if (full || cost >= bestCost) {
              cost = Infinity;
              break search;
            }
          }
        }
        if (cost < bestCost) {
          bestCost = cost;
          bestRoom = room;
        }
      }
      if (bestRoom < 0) return false;
      picked.push(bestRoom);
      if (bestCost > 0)
        for (const w of a.weeks)
          for (let k = 0; k < length; k++) {
            const other = busy[(bestRoom * weeks + w) * slots + s + k]! - 1;
            if (other < 0 || mark[other] === m) continue;
            if (clash.length >= limit) return false;
            mark[other] = m;
            clash.push(other);
          }
    }
    return true;
  }

  /** Change in rule cost if `a` were placed at `s`, assuming the way is free. */
  private delta(a: Activity, s: number, rooms: number[]): number {
    this.state.place(a.index, s, rooms);
    let d = 0;
    for (const e of this.evals.ofActivity[a.index]!) d += this.evals.list[e]!.run() * this.pull[e]! - this.cost[e]!;
    this.state.remove(a.index);
    return d;
  }

  private setRaw(e: number, now: number): void {
    this.real += (now - this.raw[e]!) * this.evals.list[e]!.factor;
    this.raw[e] = now;
    const cost = now * this.pull[e]!;
    this.total += cost - this.cost[e]!;
    this.cost[e] = cost;
  }

  private rescore(activity: number): void {
    for (const e of this.evals.ofActivity[activity]!) {
      this.setRaw(e, this.evals.list[e]!.run());
    }
  }

  private score(): Score {
    let required = 0;
    let wishes = 0;
    this.evals.list.forEach((e, i) => {
      if (e.instance.required) required += (this.raw[i]! * e.factor) / REQUIRED_FACTOR;
      else wishes += this.raw[i]! * e.factor;
    });
    let unplaced = 0;
    for (const a of this.unplaced) unplaced += this.c.activities[a]!.parts.length;
    const round = (n: number): number => Math.round(n * 1000) / 1000;
    return { unplaced, required: round(required), wishes: round(wishes) };
  }

  private bestCost = Infinity;
  private remember(): void {
    const cost = this.real + this.unplaced.length * UNPLACED_COST * 1000;
    if (cost >= this.bestCost - 1e-9) return;
    this.bestCost = cost;
    this.best = { start: this.state.start.slice(), room: this.state.room.slice(), score: this.score() };
  }

  private restoreBest(): void {
    for (const a of this.c.activities) this.state.remove(a.index);
    this.unplaced.length = 0;
    this.unplacedAt.fill(-1);
    for (const a of this.c.activities) {
      const s = this.best.start[a.index]!;
      if (s < 0) this.park(a.index);
      else this.state.place(a.index, s, this.best.room.subarray(a.firstPart, a.firstPart + a.parts.length));
    }
    this.recount();
  }

  private recount(): void {
    this.total = 0;
    this.real = 0;
    this.evals.list.forEach((e, i) => {
      this.raw[i] = e.run();
      this.cost[i] = this.raw[i]! * this.pull[i]!;
      this.total += this.cost[i]!;
      this.real += this.raw[i]! * e.factor;
    });
  }

  private pickUnplaced(): Activity | undefined {
    let best = -1;
    let value = -1;
    for (let i = 0; i < 4; i++) {
      const a = this.unplaced[Math.floor(this.rand() * this.unplaced.length)]!;
      const v = this.c.activities[a]!.starts.length ? this.difficulty[a]! * this.weight[a]! : -1;
      if (v > value) {
        value = v;
        best = a;
      }
    }
    return best < 0 ? undefined : this.c.activities[best]!;
  }

  private fillStep(): void {
    const a = this.pickUnplaced();
    if (!a) return;
    let bestSlot = -1;
    let bestValue = Infinity;
    let bestRooms: number[] = [];
    let bestClash: number[] = [];
    for (const s of a.starts) {
      if (!this.probe(a, s)) continue;
      let value = this.rand() * 0.5;
      for (const o of this.clash) value += 20 * this.weight[o]!;
      if (value >= bestValue) continue;
      const rooms = this.picked.slice();
      const clash = this.clash.slice();
      // Rules count for little here, because half a plan always has gaps.
      if (!clash.length) value += Math.max(-10, this.delta(a, s, rooms) * 0.1);
      if (value < bestValue) {
        bestValue = value;
        bestSlot = s;
        bestRooms = rooms;
        bestClash = clash;
      }
    }
    if (bestSlot < 0) {
      // Locked lessons block every time. Try the others and come back later.
      this.weight[a.index]! *= 0.5;
      return;
    }
    for (const o of bestClash) {
      this.state.remove(o);
      this.rescore(o);
      this.park(o);
      this.weight[o]! += 0.3;
      this.noteRival(a.index, o);
    }
    this.state.place(a.index, bestSlot, bestRooms);
    this.unpark(a.index);
    this.rescore(a.index);
  }

  private noteRival(a: number, b: number): void {
    for (const [x, y] of [[a, b], [b, a]] as const) {
      let m = this.rivals.get(x);
      if (!m) this.rivals.set(x, (m = new Map()));
      m.set(y, (m.get(y) ?? 0) + 1);
    }
  }

  // --- improve phase ---

  private readonly trail: { activity: number; start: number; rooms: number[] }[] = [];
  private readonly costTrail: [number, number][] = [];
  private touched = new Int32Array(0);
  private touchMark = 0;

  private roomsOf(a: Activity): number[] {
    return a.parts.map((_, i) => this.state.room[a.firstPart + i]!);
  }

  private lift(activity: number): void {
    this.trail.push({ activity, start: this.state.start[activity]!, rooms: this.roomsOf(this.c.activities[activity]!) });
    this.state.remove(activity);
  }

  private rescoreTrailed(activity: number): void {
    for (const e of this.evals.ofActivity[activity]!) {
      const now = this.evals.list[e]!.run();
      if (now === this.raw[e]) continue;
      if (this.touched[e] !== this.touchMark) {
        this.touched[e] = this.touchMark;
        this.costTrail.push([e, this.raw[e]!]);
      }
      this.setRaw(e, now);
    }
  }

  private undo(): void {
    for (const t of this.trail) this.state.remove(t.activity);
    for (const t of this.trail) if (t.start >= 0) this.state.place(t.activity, t.start, t.rooms);
    for (const [e, was] of this.costTrail) this.setRaw(e, was);
  }

  /** Finds the best clash-free place. Looks at `slotHint` first. */
  private reinsert(activity: number, slotHint: number, avoid: number): boolean {
    const a = this.c.activities[activity]!;
    let bestValue = Infinity;
    let bestSlot = -1;
    let bestRooms: number[] = [];
    const n = a.starts.length;
    const offset = Math.floor(this.rand() * n);
    let looked = 0;
    for (let i = -1; i < n && looked < 14; i++) {
      const s = i < 0 ? slotHint : a.starts[(offset + i) % n]!;
      if (s === avoid || (i < 0 && !a.starts.includes(s))) continue;
      if (!this.probe(a, s, 0)) continue;
      looked++;
      const rooms = this.picked.slice();
      const v = this.delta(a, s, rooms);
      if (v < bestValue) {
        bestValue = v;
        bestSlot = s;
        bestRooms = rooms;
      }
    }
    if (bestSlot < 0) return false;
    this.state.place(activity, bestSlot, bestRooms);
    this.rescoreTrailed(activity);
    return true;
  }

  /** Puts a block where a single other one is in the way, and returns that one. -1 when there is no such place. */
  private pushOut(activity: number): number {
    const a = this.c.activities[activity]!;
    const n = a.starts.length;
    const offset = Math.floor(this.rand() * n);
    let bestValue = Infinity;
    let bestSlot = -1;
    let bestRooms: number[] = [];
    let out = -1;
    let looked = 0;
    for (let i = 0; i < n && looked < CHAIN.tries; i++) {
      const s = a.starts[(offset + i) % n]!;
      if (!this.probe(a, s, 1) || !this.clash.length) continue;
      const other = this.clash[0]!;
      if (this.trail.some((t) => t.activity === other)) continue;
      looked++;
      const rooms = this.picked.slice();
      const v = this.delta(a, s, rooms) + (this.repairing ? 0.1 * this.want[other]! : 0);
      if (v < bestValue) {
        bestValue = v;
        bestSlot = s;
        bestRooms = rooms;
        out = other;
      }
    }
    if (out < 0) return -1;
    this.lift(out);
    this.state.place(activity, bestSlot, bestRooms);
    this.rescoreTrailed(activity);
    this.rescoreTrailed(out);
    return out;
  }

  private pickForImprove(): Activity {
    const { rand } = this;
    if (this.unplaced.length && rand() < 0.3) {
      const a = this.c.activities[this.unplaced[Math.floor(rand() * this.unplaced.length)]!]!;
      if (a.starts.length && a.lockedStart < 0) return a;
    }
    if (rand() < 0.75) {
      // Random probing finds a broken rule fast while there are many. The scan covers the end game.
      const n = this.evals.list.length;
      let e = -1;
      let heaviest = 0;
      for (let i = 0; i < 12; i++) {
        const x = Math.floor(rand() * n);
        if (this.cost[x]! > heaviest) {
          heaviest = this.cost[x]!;
          e = x;
        }
      }
      if (e < 0 && n) {
        const from = Math.floor(rand() * n);
        for (let i = 0; i < n && e < 0; i++) if (this.cost[(from + i) % n]! > 0) e = (from + i) % n;
      }
      if (e >= 0) {
        const candidates = this.activitiesOfEval(e);
        const aimed = rand() < 0.4 ? this.fillHole(e, candidates) : undefined;
        if (aimed) return aimed;
        const a = this.c.activities[candidates[Math.floor(rand() * candidates.length)]!]!;
        if (a.lockedStart < 0 && a.starts.length) return a;
      }
    }
    return this.c.activities[this.movable[Math.floor(rand() * this.movable.length)]!]!;
  }

  /** Gaps and late starts are mended by moving something in, not by moving their neighbours. */
  private fillHole(e: number, candidates: number[]): Activity | undefined {
    const { resource } = this.evals.list[e]!;
    if (resource < 0) return undefined;
    const { slots, periods, days, activities } = this.c;
    const from = Math.floor(this.rand() * days);
    let hole = -1;
    for (let i = 0; i < days && hole < 0; i++) {
      const d = (from + i) % days;
      const last = this.state.dayLast(resource, d);
      const at = Math.floor(this.rand() * (last + 1));
      for (let k = 0; k <= last; k++) {
        const s = d * periods + ((at + k) % (last + 1));
        if (!this.state.busy[resource * slots + s] && !this.c.blocked[resource * slots + s]) {
          hole = s;
          break;
        }
      }
    }
    if (hole < 0) return undefined;
    for (let i = 0; i < 6; i++) {
      const a = activities[candidates[Math.floor(this.rand() * candidates.length)]!]!;
      if (a.lockedStart >= 0 || !a.starts.includes(hole)) continue;
      this.aim = hole;
      return a;
    }
    return undefined;
  }

  private evalActivities: number[][] | undefined;
  private activitiesOfEval(e: number): number[] {
    if (!this.evalActivities) {
      this.evalActivities = this.evals.list.map(() => []);
      this.evals.ofActivity.forEach((list, a) => list.forEach((x) => this.evalActivities![x]!.push(a)));
    }
    return this.evalActivities[e]!;
  }

  /** Slot that would mend the broken rule `pickForImprove` found, or -1. */
  private aim = -1;

  /** Looks at a few times and takes the one with the fewest blocks in the way. */
  private guessTime(a: Activity, old: number): number {
    let target = -1;
    let fewest = Infinity;
    for (let i = 0; i < 6; i++) {
      const s = i === 0 && this.aim >= 0 ? this.aim : a.starts[Math.floor(this.rand() * a.starts.length)]!;
      if (s === old || !this.probe(a, s, 6)) continue;
      let v = this.clash.length + this.rand() * 2;
      // Blocks that are hard to place should stay where they are.
      if (this.repairing) for (const o of this.clash) v += 0.01 * (this.want[o]! - WANT.low);
      if (v < fewest) {
        fewest = v;
        target = s;
      }
    }
    return target;
  }

  /** Works out what each time would do to the rules. Slower, but it finds the rare time that mends a tight plan. */
  private weighTimes(a: Activity, old: number): number {
    const rooms = this.roomsOf(a);
    if (old >= 0) this.state.remove(a.index);
    let target = -1;
    let lowest = Infinity;
    const all = a.starts.length <= WEIGH.times;
    for (let i = 0; i < Math.min(a.starts.length, WEIGH.times); i++) {
      const s = a.starts[all ? i : Math.floor(this.rand() * a.starts.length)]!;
      if (s === old || !this.probe(a, s, 6)) continue;
      let v = this.rand() * WEIGH.noise;
      for (const o of this.clash) v += this.perClash + 0.1 * (this.want[o]! - WANT.low);
      v += this.delta(a, s, this.picked);
      if (v < lowest) {
        lowest = v;
        target = s;
      }
    }
    if (old >= 0) this.state.place(a.index, old, rooms);
    return target;
  }

  private improveStep(temperature: number): void {
    this.aim = -1;
    const a = this.pickForImprove();
    const old = this.state.start[a.index]!;
    if (a.starts.length < 2 && old >= 0 && !a.parts.some((p) => p.rooms.length > 1)) return;
    const target = this.repairing && this.rand() < WEIGH.share ? this.weighTimes(a, old) : this.guessTime(a, old);
    if (target < 0) return;
    this.probe(a, target);
    const rooms = this.picked.slice();
    const clash = this.clash.slice().sort((x, y) => this.c.activities[y]!.length - this.c.activities[x]!.length);

    this.trail.length = 0;
    this.costTrail.length = 0;
    this.touchMark++;
    const before = this.total;
    this.lift(a.index);
    for (const o of clash) this.lift(o);
    this.state.place(a.index, target, rooms);
    this.rescoreTrailed(a.index);
    for (const o of clash) this.rescoreTrailed(o);

    const homeless: number[] = [];
    let spare = CHAIN.blocks;
    // `clash` grows while a block without a free place pushes out another one.
    for (const o of clash) {
      if (this.reinsert(o, old, target)) continue;
      const out = spare > 0 ? this.pushOut(o) : -1;
      if (out < 0) homeless.push(o);
      else {
        spare--;
        clash.push(out);
      }
    }
    // A block may take the place of an unplaced one, but never leave more unplaced than before.
    if (!this.repairing && homeless.length > (old < 0 ? 1 : 0)) {
      this.undo();
      return;
    }
    let change = this.total - before;
    if (this.repairing) {
      if (old < 0) change -= this.want[a.index]!;
      for (const o of homeless) change += this.want[o]!;
    } else if (old < 0 && !homeless.length) change -= UNPLACED_COST;
    if (change > 0 && this.rand() >= Math.exp(-change / temperature)) {
      this.undo();
      return;
    }
    if (old < 0) this.unpark(a.index);
    for (const o of homeless) this.park(o);
  }

  /** Clears one day, or its afternoon, for a teacher who should work fewer of them. Single moves rarely get there. */
  private clearDayStep(temperature: number): void {
    const { e, from } = this.dayRules[Math.floor(this.rand() * this.dayRules.length)]!;
    if (!(this.cost[e]! > 0)) return;
    const { resource } = this.evals.list[e]!;
    const { days, periods, slots, activities } = this.c;
    const week = resource * slots;
    const used = (d: number): number => {
      let n = 0;
      for (let p = from; p < periods; p++) if (this.state.busy[week + d * periods + p]) n++;
      return n;
    };
    let day = -1;
    let lightest = Infinity;
    for (let d = 0; d < days; d++) {
      const n = used(d) * (1 + this.rand());
      if (n > 0 && n < lightest) {
        lightest = n;
        day = d;
      }
    }
    if (day < 0) return;
    const moving = new Set<number>();
    for (let p = from; p < periods; p++) {
      const a = this.state.busy[week + day * periods + p]! - 1;
      if (a >= 0) moving.add(a);
    }
    if ([...moving].some((a) => activities[a]!.lockedStart >= 0)) return;
    this.trail.length = 0;
    this.costTrail.length = 0;
    this.touchMark++;
    const before = this.total;
    const homeless: { activity: number; hint: number }[] = [];
    for (const a of moving) this.lift(a);
    for (const index of moving) {
      const a = activities[index]!;
      let bestSlot = -1;
      let fewest = 3.5;
      const offset = Math.floor(this.rand() * a.starts.length);
      for (let i = 0; i < a.starts.length && fewest > 0.5; i++) {
        const s = a.starts[(offset + i) % a.starts.length]!;
        const d = Math.floor(s / periods);
        // Staying inside the other working days is the whole point.
        if ((s % periods) + a.length > from && (d === day || !used(d))) continue;
        if (!this.probe(a, s) || this.clash.some((o) => moving.has(o))) continue;
        const v = this.clash.length + this.rand() * 0.5;
        if (v < fewest) {
          fewest = v;
          bestSlot = s;
        }
      }
      if (bestSlot < 0) return this.undo();
      this.probe(a, bestSlot);
      const rooms = this.picked.slice();
      for (const o of this.clash.slice()) {
        homeless.push({ activity: o, hint: this.trail.find((t) => t.activity === index)!.start });
        this.lift(o);
      }
      this.state.place(index, bestSlot, rooms);
    }
    for (const t of this.trail) this.rescoreTrailed(t.activity);
    for (const h of homeless) if (!this.reinsert(h.activity, h.hint, -1)) return this.undo();
    const change = this.total - before;
    if (change > 0 && this.rand() >= Math.exp(-change / temperature)) this.undo();
  }

  private repairing = false;
  /** How much each block wants a place while repairing. */
  private want = new Float64Array(0);

  private startRepair(): void {
    if (!this.solvable && !this.evals.list.some((e) => e.instance.required)) return;
    this.repairing = true;
    this.want = new Float64Array(this.c.activities.length).fill(WANT.low);
    this.evals.list.forEach((e, i) => { if (e.instance.required) this.pull[i] = (e.factor * REPAIR.low) / REQUIRED_FACTOR; });
    this.recount();
  }
  private repairStep(): void {
    if (this.dayRules.length && this.rand() < 0.3) this.clearDayStep(REPAIR.heat);
    else this.improveStep(REPAIR.heat);
    this.remember();
    const { score } = this.best;
    const t = (this.stepBudget() - this.improveFrom) / Math.max(1e-9, 1 - this.improveFrom);
    if (!this.relaxed && t > REPAIR.share * 0.6 && this.best.score.unplaced) this.relax();
    if ((score.required < 1e-6 && !score.unplaced) || t > REPAIR.share) {
      this.repairing = false;
      this.evals.list.forEach((e, i) => (this.pull[i] = e.factor));
      this.restoreBest();
      this.improveFrom = this.stepBudget();
      return;
    }
    if (this.moves % REPAIR.every) return;
    this.want.forEach((_, i) => {
      this.want[i] = this.unplacedAt[i]! >= 0 ? Math.min(WANT.top, this.want[i]! * WANT.grow) : Math.max(WANT.low, this.want[i]! * WANT.shrink);
    });
    this.evals.list.forEach((e, i) => {
      if (!e.instance.required) return;
      const unit = e.factor / REQUIRED_FACTOR;
      const next = this.raw[i]! > 0 ? Math.min(REPAIR.top, this.pull[i]! * REPAIR.grow) : Math.max(REPAIR.low * unit, this.pull[i]! * REPAIR.shrink);
      this.pull[i] = next;
      const cost = this.raw[i]! * next;
      this.total += cost - this.cost[i]!;
      this.cost[i] = cost;
    });
  }
  private relax(): void {
    this.relaxed = true;
    for (const a of this.c.activities) a.starts = a.physicalStarts;
  }

  private stepBudget(): number {
    return this.maxMoves < Infinity ? this.moves / this.maxMoves : this.elapsed / this.timeMs;
  }

  private get solvable(): boolean {
    return this.unplaced.some((a) => this.c.activities[a]!.starts.length > 0);
  }

  /** Works for about `ms` milliseconds. Returns true when it is finished. */
  run(ms = 50): boolean {
    if (this.phase === 'done') return true;
    if (!this.touched.length) this.touched = new Int32Array(this.evals.list.length);
    const began = performance.now();
    const elapsedBefore = this.elapsed;
    for (;;) {
      // The clock is slow compared to a move, so only look at it now and then.
      if (this.moves % 32 === 0) {
        const now = performance.now();
        this.elapsed = elapsedBefore + now - began;
        if (this.elapsed >= this.timeMs || this.moves >= this.maxMoves) {
          this.finish();
          return true;
        }
        if (now - began >= ms) return false;
      }
      this.moves++;
      if (this.phase === 'fill') {
        if (this.solvable) this.fillStep();
        if (this.unplaced.length < this.fewest) {
          this.fewest = this.unplaced.length;
          this.sinceBest = 0;
        } else this.sinceBest++;
        this.remember();
        const stuck = this.sinceBest > 4000 + 20 * this.c.activities.length;
        if (!this.solvable || (stuck && this.stepBudget() > 0.15) || this.stepBudget() > 0.5) {
          if (this.unplaced.length) this.restoreBest();
          this.phase = 'improve';
          this.improveFrom = this.stepBudget();
          this.startRepair();
          if (!this.movable.length) {
            this.finish();
            return true;
          }
        }
      } else {
        if (this.repairing) {
          this.repairStep();
          continue;
        }
        const t = (this.stepBudget() - this.improveFrom) / Math.max(1e-9, 1 - this.improveFrom);
        // Three rounds of cooling: the later ones start from a good plan and shake it less.
        const round = Math.min(2, Math.floor(t * 3));
        const within = t * 3 - round;
        const hot = HEAT[round]!;
        if (round === 2 && !this.relaxed && this.unplaced.length) {
          this.restoreBest();
          this.relax();
        }
        const temperature = hot * Math.pow(COLD / hot, Math.min(1, within));
        if (this.dayRules.length && this.rand() < 0.3) this.clearDayStep(temperature);
        else this.improveStep(temperature);
        this.remember();
        if (this.real < 1e-6 && !this.solvable) {
          this.finish();
          return true;
        }
      }
    }
  }

  private finish(): void {
    this.remember();
    this.restoreBest();
    this.phase = 'done';
  }

  progress(): Progress {
    return { ...this.best.score, phase: this.phase, moves: this.moves, progress: this.phase === 'done' ? 1 : Math.min(1, this.stepBudget()) };
  }

  /** The best plan so far. Can be called at any time. */
  solution(): Solution {
    const snapshot = new State(this.c);
    for (const a of this.c.activities) {
      const s = this.best.start[a.index]!;
      if (s >= 0) snapshot.place(a.index, s, this.best.room.subarray(a.firstPart, a.firstPart + a.parts.length));
    }
    const lessonId = (activity: number): string => this.school.lessons[this.c.activities[activity]!.parts[0]!.lesson]!.id;
    const unplacedBlocks: UnplacedBlock[] = [];
    for (const a of this.c.activities) {
      if (this.best.start[a.index]! >= 0) continue;
      const rivals = [...(this.rivals.get(a.index) ?? [])].sort((x, y) => y[1] - x[1]).map(([o]) => lessonId(o));
      for (const p of a.parts)
        unplacedBlocks.push({ lessonId: this.school.lessons[p.lesson]!.id, block: p.block, rivals: [...new Set(rivals)].slice(0, 5) });
    }
    return { ...this.best.score, plan: snapshot.toPlan(), unplacedBlocks, moves: this.moves };
  }
}

/** Plans a school and gives the event loop some air in between. */
export async function solve(
  school: School,
  options: SolveOptions & { onProgress?: (p: Progress) => void; signal?: AbortSignal } = {},
): Promise<Solution> {
  const solver = new Solver(school, options);
  while (!solver.run(40) && !options.signal?.aborted) {
    options.onProgress?.(solver.progress());
    await new Promise((r) => setTimeout(r, 0));
  }
  options.onProgress?.(solver.progress());
  return solver.solution();
}
