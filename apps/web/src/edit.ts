import { getRule, type Lesson, type ParamSpec, type RuleInstance, type School } from 'bellwerk';

export type ListKey = 'subjects' | 'teachers' | 'classes' | 'rooms';

export const lessonsUsing = (school: School, key: ListKey, id: string): Lesson[] =>
  school.lessons.filter((l) =>
    key === 'subjects' ? l.subjectId === id
    : key === 'teachers' ? l.teacherIds.includes(id)
    : key === 'classes' ? l.audience.some((a) => a.classId === id)
    : !!l.roomIds?.includes(id) || Object.values(l.blockRoomIds ?? {}).some((r) => r.includes(id)),
  );

/** Drops plan entries and rule targets that point to lessons or blocks that no longer exist. */
export function tidy(school: School): School {
  const lessons = new Map(school.lessons.map((l) => [l.id, l]));
  const known = {
    teacherIds: new Set(school.teachers.map((x) => x.id)),
    classIds: new Set(school.classes.map((x) => x.id)),
    subjectIds: new Set(school.subjects.map((x) => x.id)),
    lessonIds: new Set(school.lessons.map((x) => x.id)),
  };
  const rooms = new Set(school.rooms.map((r) => r.id));
  const rules = school.rules.flatMap((rule): RuleInstance[] => {
    if (!rule.on) return [rule];
    const on = { ...rule.on };
    for (const key of ['teacherIds', 'classIds', 'subjectIds', 'lessonIds'] as const) {
      const ids = on[key];
      if (!ids) continue;
      const left = ids.filter((id) => known[key].has(id));
      // Without its last target a rule would suddenly apply to everyone.
      if (ids.length && !left.length) return [];
      on[key] = left;
    }
    return [{ ...rule, on }];
  });
  return {
    ...school,
    rules,
    plan: school.plan.flatMap((p) => {
      const length = lessons.get(p.lessonId)?.blocks[p.block];
      if (length === undefined || p.day >= school.days.length || p.period + length > school.periods.length) return [];
      if (p.roomId === undefined || rooms.has(p.roomId)) return [p];
      const { roomId: _, ...rest } = p;
      return [rest];
    }),
    covers: school.covers?.filter((c) => lessons.has(c.lessonId) && (!c.teacherId || known.teacherIds.has(c.teacherId)) && (!c.roomId || rooms.has(c.roomId))),
    ...(school.dutyPosts ? { dutyPosts: school.dutyPosts.filter((p) => p.after < school.periods.length).map((p) => (p.days ? { ...p, days: p.days.filter((d) => d < school.days.length) } : p)) } : {}),
    ...(school.duties ? { duties: school.duties.filter((d) => known.teacherIds.has(d.teacherId) && d.day < school.days.length && school.dutyPosts?.some((p) => p.id === d.postId && p.after < school.periods.length)) } : {}),
    ...(school.dutyCovers ? { dutyCovers: school.dutyCovers.filter((d) => known.teacherIds.has(d.teacherId) && known.teacherIds.has(d.absentTeacherId) && school.dutyPosts?.some((p) => p.id === d.postId && p.after < school.periods.length)) } : {}),
    absences: school.absences?.filter((a) => (a.kind === 'teacher' ? known.teacherIds : a.kind === 'class' ? known.classIds : rooms).has(a.refId)),
  };
}

export function removeItem(school: School, key: ListKey, id: string): School {
  const without = (ids: string[] | undefined): string[] | undefined => ids?.filter((x) => x !== id);
  let lessons = school.lessons;
  if (key === 'subjects') lessons = lessons.filter((l) => l.subjectId !== id);
  if (key === 'teachers') lessons = lessons.map((l) => ({ ...l, teacherIds: without(l.teacherIds)! }));
  if (key === 'classes') lessons = lessons.flatMap((l) => { const audience = l.audience.filter((a) => a.classId !== id); return l.audience.length && !audience.length ? [] : [{ ...l, audience }]; });
  if (key === 'rooms')
    lessons = lessons.map((l) => {
      const next: Lesson = { ...l };
      if (l.roomIds) next.roomIds = without(l.roomIds)!;
      if (l.blockRoomIds) next.blockRoomIds = Object.fromEntries(Object.entries(l.blockRoomIds).map(([b, r]) => [b, without(r)!]));
      return next;
    });
  return tidy({
    ...school,
    lessons,
    subjects: key === 'subjects' ? school.subjects.filter((x) => x.id !== id) : school.subjects,
    teachers: (key === 'teachers' ? school.teachers.filter((x) => x.id !== id) : school.teachers).map((t) => (key === 'subjects' && t.subjectIds ? { ...t, subjectIds: without(t.subjectIds)! } : t)),
    classes: (key === 'classes' ? school.classes.filter((x) => x.id !== id) : school.classes).map((c) => { if (key !== 'rooms' || c.homeRoomId !== id) return c; const { homeRoomId: _, ...rest } = c; return rest; }),
    rooms: key === 'rooms' ? school.rooms.filter((x) => x.id !== id) : school.rooms,
  });
}

/** Removes a period or a day and shifts everything after it. */
export function removeTime(school: School, axis: 0 | 1, index: number): School {
  const shiftSlots = (slots: [number, number][] | undefined): [number, number][] | undefined =>
    slots?.filter((s) => s[axis] !== index).map((s) => { const n: [number, number] = [...s]; if (n[axis] > index) n[axis]--; return n; });
  const blocked = <T extends { blocked?: [number, number][] }>(x: T): T => (x.blocked ? { ...x, blocked: shiftSlots(x.blocked)! } : x);
  const earlier = (n: number, isEnd: boolean): number => (n > index || (isEnd && n === index) ? n - 1 : n);
  const params = (r: RuleInstance): RuleInstance => {
    const specs = Object.entries((getRule(r.type)?.params ?? {}) as Record<string, ParamSpec>);
    const moved = specs.flatMap(([key, spec]): [string, unknown][] =>
      Array.isArray(r.params?.[key]) ? [[key, shiftSlots(r.params![key] as [number, number][])]]
      : axis === 1 && spec.kind === 'period' && typeof r.params?.[key] === 'number' ? [[key, Math.max(0, Math.min(school.periods.length - 2, earlier(r.params![key] as number, key === 'to' || r.type === 'class.endBy')))]]
      : [],
    );
    return moved.length ? { ...r, params: { ...r.params, ...Object.fromEntries(moved) } } : r;
  };
  const lengths = new Map(school.lessons.map((l) => [l.id, l.blocks]));
  return tidy({
    ...school,
    days: axis === 0 ? school.days.filter((_, i) => i !== index) : school.days,
    periods: axis === 1 ? school.periods.filter((_, i) => i !== index) : school.periods,
    teachers: school.teachers.map(blocked),
    classes: school.classes.map((c) => ({ ...blocked(c), ...(c.groups ? { groups: c.groups.map(blocked) } : {}) })),
    rooms: school.rooms.map(blocked),
    rules: school.rules.map(params),
    ...(school.absences && axis === 1 ? {
      absences: school.absences.flatMap((a) => {
        const next = { ...a, ...(a.firstPeriod === undefined ? {} : { firstPeriod: earlier(a.firstPeriod, false) }), ...(a.lastPeriod === undefined ? {} : { lastPeriod: earlier(a.lastPeriod, true) }) };
        return a.from === a.to && ((next.firstPeriod ?? 0) > (next.lastPeriod ?? Infinity) || (next.firstPeriod ?? 0) >= school.periods.length - 1) ? [] : [next];
      }),
    } : {}),
    ...(school.dutyPosts ? { dutyPosts: axis === 1 ? school.dutyPosts.map((p) => (p.after >= index ? { ...p, after: p.after - 1 } : p)) : school.dutyPosts.map((p) => (p.days ? { ...p, days: p.days.filter((d) => d !== index).map((d) => (d > index ? d - 1 : d)) } : p)) } : {}),
    ...(school.duties && axis === 0 ? { duties: school.duties.filter((d) => d.day !== index).map((d) => (d.day > index ? { ...d, day: d.day - 1 } : d)) } : {}),
    plan: school.plan.flatMap((p) => {
      if (axis === 0) return p.day === index ? [] : [{ ...p, day: p.day > index ? p.day - 1 : p.day }];
      const length = lengths.get(p.lessonId)?.[p.block] ?? 1;
      return p.period <= index && index < p.period + length ? [] : [{ ...p, period: p.period > index ? p.period - 1 : p.period }];
    }),
  });
}
