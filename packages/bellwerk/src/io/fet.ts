import type { Audience, Group, Lesson, Placement, RuleInstance, RuleTarget, School, SchoolClass, Slot } from '../model.js';
import { Ids, Notes, type ImportResult } from './report.js';
import { child, children, parseXml, text, texts, type XmlNode } from './xml.js';

/**
 * Reads the data files of FET (https://lalescu.ro/liviu/fet/), the long-running
 * free timetabling program. Written from the files FET produces, not from its code.
 */

interface FetActivity {
  id: string;
  teachers: string[];
  subject: string;
  students: string[];
  tags: string[];
  length: number;
  lessonId: string;
  block: number;
}

/** Rules that FET has once for one person ("Teacher…") and once for all ("Teachers…"). */
const PERSON_RULES: Record<string, { type: string; params: (c: XmlNode) => Record<string, number> }> = {
  MaxGapsPerWeek: { type: 'gaps', params: (c) => ({ max: num(c, 'Max_Gaps') }) },
  MaxDaysPerWeek: { type: 'maxDays', params: (c) => ({ max: num(c, 'Max_Days_Per_Week') }) },
  MaxHoursDaily: { type: 'maxPerDay', params: (c) => ({ max: num(c, 'Maximum_Hours_Daily') }) },
  MinHoursDaily: { type: 'minPerDay', params: (c) => ({ min: num(c, 'Minimum_Hours_Daily') }) },
  MaxHoursContinuously: { type: 'maxInARow', params: (c) => ({ max: num(c, 'Maximum_Hours_Continuously') }) },
  EarlyMaxBeginningsAtSecondHour: { type: 'startBy', params: (c) => ({ period: 0, lateDays: num(c, 'Max_Beginnings_At_Second_Hour') }) },
};

const num = (n: XmlNode, name: string): number => Number(text(n, name)) || 0;

export function importFet(xml: string): ImportResult {
  const root = parseXml(xml);
  if (root.name.toLowerCase() !== 'fet') throw new Error('This is not a FET file');
  const notes = new Notes();
  const mode = text(root, 'Mode');
  if (mode && mode !== 'Official') notes.add('changed', `the "${mode}" mode, read as a plain week`);

  const dayNames = children(child(root, 'Days_List'), 'Day').map((d) => text(d, 'Name'));
  const hourNames = children(child(root, 'Hours_List'), 'Hour').map((h) => text(h, 'Name'));
  // Old files list the names directly.
  if (!dayNames.length) dayNames.push(...texts(child(root, 'Days_List'), 'Name'));
  if (!hourNames.length) hourNames.push(...texts(child(root, 'Hours_List'), 'Name'));
  if (!dayNames.length || !hourNames.length) throw new Error('This FET file has no days or hours');
  const dayIndex = new Map(dayNames.map((n, i) => [n, i]));
  const hourIndex = new Map(hourNames.map((n, i) => [n, i]));

  const subjectIds = new Ids('s');
  const teacherIds = new Ids('t');
  const roomIds = new Ids('r');
  const classIds = new Ids('c');
  const ruleIds = new Ids('rule');

  /** Names that differ only in spaces at the ends count as one. */
  const unique = <T extends { id: string }>(list: T[]): T[] => [...new Map(list.map((x) => [x.id, x])).values()];
  const subjects = unique(children(child(root, 'Subjects_List'), 'Subject').map((s) => ({ id: subjectIds.get(text(s, 'Name')), name: text(s, 'Name') })));
  const teachers: School['teachers'] = unique(children(child(root, 'Teachers_List'), 'Teacher').map((t) => {
    const qualified = texts(child(t, 'Qualified_Subjects'), 'Qualified_Subject').filter((q) => subjectIds.has(q));
    return {
      id: teacherIds.get(text(t, 'Name')),
      name: text(t, 'Name'),
      ...(qualified.length ? { subjectIds: qualified.map((q) => subjectIds.get(q)) } : {}),
    };
  }));
  const rooms: School['rooms'] = [];
  for (const r of children(child(root, 'Rooms_List'), 'Room')) {
    if (text(r, 'Virtual') === 'true') {
      notes.add('skipped', 'virtual rooms');
      continue;
    }
    if (roomIds.has(text(r, 'Name'))) continue;
    const capacity = num(r, 'Capacity');
    rooms.push({ id: roomIds.get(text(r, 'Name')), name: text(r, 'Name'), ...(capacity && capacity < 30000 ? { capacity } : {}) });
  }

  // --- students ---
  const activityNodes = children(child(root, 'Activities_List'), 'Activity').filter((a) => text(a, 'Active') !== 'false' && text(a, 'Active') !== 'no');
  const mentioned = new Set(activityNodes.flatMap((a) => texts(a, 'Students')));
  const classes: SchoolClass[] = [];
  const audienceOf = new Map<string, Audience>();
  for (const year of children(child(root, 'Students_List'), 'Year')) {
    const yearName = text(year, 'Name');
    const groups = children(year, 'Group').map((g) => ({
      name: text(g, 'Name'),
      size: num(g, 'Number_of_Students'),
      subgroups: children(g, 'Subgroup').map((s) => text(s, 'Name')),
    }));
    const cohortsOf = (g: { name: string; subgroups: string[] }): string[] => (g.subgroups.length ? g.subgroups : [g.name]);
    const all = groups.flatMap(cohortsOf);
    // Some schools use the FET year for a grade and the FET group for a class.
    const groupsAreClasses =
      !mentioned.has(yearName) && groups.some((g) => g.subgroups.length && mentioned.has(g.name)) && new Set(all).size === all.length;
    const sources = groupsAreClasses
      ? groups.map((g) => ({ name: g.name, size: g.size, parts: g.subgroups.map((s) => ({ name: s, cohorts: [s] })), cohorts: cohortsOf(g) }))
      : [
          {
            name: yearName,
            size: num(year, 'Number_of_Students'),
            parts: [
              ...groups.map((g) => ({ name: g.name, cohorts: cohortsOf(g) })),
              ...groups.flatMap((g) => g.subgroups.map((s) => ({ name: s, cohorts: [s] }))),
            ],
            cohorts: all,
          },
        ];
    for (const s of sources) {
      const id = classIds.get(s.name);
      const groupIds = new Ids('g');
      const seen = new Set<string>();
      const list: Group[] = [];
      for (const p of s.parts) {
        if (seen.has(p.name)) continue;
        seen.add(p.name);
        // Every cohort has to stay in some group, even if no lesson names it.
        if (!mentioned.has(p.name) && !(p.cohorts.length === 1 && p.cohorts[0] === p.name)) continue;
        const group: Group = { id: groupIds.get(p.name), name: p.name, cohorts: p.cohorts };
        list.push(group);
        if (!audienceOf.has(p.name)) audienceOf.set(p.name, { classId: id, groupId: group.id });
      }
      classes.push({ id, name: s.name, ...(s.size ? { size: s.size } : {}), ...(list.length ? { groups: list } : {}) });
      audienceOf.set(s.name, { classId: id });
    }
  }

  // --- lessons ---
  const lessons: Lesson[] = [];
  const activities = new Map<string, FetActivity>();
  const bySplit = new Map<string, Lesson>();
  for (const a of activityNodes) {
    const who = texts(a, 'Teacher').filter((t) => teacherIds.has(t));
    const students = texts(a, 'Students').filter((s) => audienceOf.has(s));
    const subject = text(a, 'Subject');
    const id = text(a, 'Id');
    const length = num(a, 'Duration') || 1;
    const split = text(a, 'Activity_Group_Id');
    const key = split && split !== '0' ? [split, subject, who, students].join('\u0000') : `single ${id}`;
    let lesson = bySplit.get(key);
    if (!lesson) {
      lesson = {
        id: `l${id}`,
        subjectId: subjectIds.get(subject),
        teacherIds: who.map((t) => teacherIds.get(t)),
        audience: students.map((s) => audienceOf.get(s)!),
        blocks: [],
      };
      bySplit.set(key, lesson);
      lessons.push(lesson);
    }
    activities.set(id, { id, teachers: who, subject, students, tags: texts(a, 'Activity_Tag'), length, lessonId: lesson.id, block: lesson.blocks.length });
    lesson.blocks.push(length);
  }
  const lessonById = new Map(lessons.map((l) => [l.id, l]));
  const ofLesson = new Map<string, FetActivity[]>();
  for (const a of activities.values()) ofLesson.set(a.lessonId, [...(ofLesson.get(a.lessonId) ?? []), a]);

  // --- constraints ---
  const slot = (n: XmlNode, day: string, hour: string): Slot | undefined => {
    const d = dayIndex.get(text(n, day));
    const h = hourIndex.get(text(n, hour));
    return d === undefined || h === undefined ? undefined : [d, h];
  };
  const slotList = (c: XmlNode): Slot[] =>
    c.children.flatMap((n) => {
      const s =
        n.name === 'Preferred_Time_Slot' ? slot(n, 'Preferred_Day', 'Preferred_Hour')
        : n.name === 'Preferred_Starting_Time' ? slot(n, 'Preferred_Starting_Day', 'Preferred_Starting_Hour')
        : n.name === 'Not_Available_Time' || n.name === 'Break_Time' ? slot(n, 'Day', 'Hour')
        : undefined;
      return s ? [s] : [];
    });
  const rules: RuleInstance[] = [];
  const merged = new Map<string, RuleInstance>();
  const addRule = (c: XmlNode, type: string, params: Record<string, unknown>, on?: RuleTarget): void => {
    const percent = Number(text(c, 'Weight_Percentage') || text(c, 'Weight') || 100);
    const strength = percent >= 100 ? { required: true } : { weight: Math.max(1, Math.min(10, Math.round(percent / 10))) };
    const targetKey = on ? (Object.keys(on)[0] as 'teacherIds' | 'classIds' | 'lessonIds') : undefined;
    const key = JSON.stringify([type, params, strength, targetKey, on?.blocks]);
    // Many FET constraints say the same about different people. One rule can hold them all.
    if (targetKey && !type.startsWith('lessons.')) {
      const known = merged.get(key);
      if (known) {
        const list = known.on![targetKey]!;
        for (const id of on![targetKey]!) if (!list.includes(id)) list.push(id);
        return;
      }
    }
    const rule: RuleInstance = { id: ruleIds.get(`${type} ${rules.length}`), type, params, ...strength, ...(on ? { on } : {}) };
    rules.push(rule);
    merged.set(key, rule);
  };
  const roomsOf = new Map<FetActivity, string[]>();
  /** Target for some blocks of a lesson, or for all of it. */
  const blocksOf = (lessonId: string, blocks: number[]): RuleTarget => ({
    lessonIds: [lessonId],
    ...(new Set(blocks).size < lessonById.get(lessonId)!.blocks.length ? { blocks: [...new Set(blocks)].sort((a, b) => a - b) } : {}),
  });
  const setRooms = (list: string[], pick: (a: FetActivity) => boolean, strong: boolean): void => {
    const ids = list.filter((r) => roomIds.has(r)).map((r) => roomIds.get(r));
    if (!ids.length) return;
    for (const a of activities.values()) if (pick(a) && (strong || !roomsOf.has(a))) roomsOf.set(a, ids);
  };
  const roomsIn = (c: XmlNode): string[] => [...texts(c, 'Preferred_Room'), ...texts(c, 'Room')];
  const plan: Placement[] = [];
  const sameTime = new Map<string, { lessons: string[]; blocks: Set<number>; node: XmlNode }>();
  const covers = (s: Slot[], length: number): Slot[] => {
    const set = new Map<string, Slot>();
    for (const [d, p] of s) for (let k = 0; k < length && p + k < hourNames.length; k++) set.set(`${d}:${p + k}`, [d, p + k]);
    return [...set.values()];
  };
  const lessonsWhere = (pick: (a: FetActivity) => boolean): string[] => [...new Set([...activities.values()].filter(pick).map((a) => a.lessonId))];

  for (const c of [...(child(root, 'Time_Constraints_List')?.children ?? []), ...(child(root, 'Space_Constraints_List')?.children ?? [])]) {
    const name = c.name.replace(/^Constraint/, '');
    if (name.startsWith('Basic') || text(c, 'Active') === 'false' || text(c, 'Active') === 'no') continue;
    const skip = (): void => notes.add('skipped', name);
    // A room that is only preferred can't be a must here, so it is left out.
    if (name.includes('PreferredRoom') || name.includes('HomeRoom')) {
      if (Number(text(c, 'Weight_Percentage') || 100) < 100) {
        notes.add('skipped', `${name} below 100 %`);
        continue;
      }
    }
    const ids = texts(c, 'Activity_Id').filter((id) => activities.has(id));

    const person = /^(Teachers|Teacher|StudentsSet|Students)([A-Z]\w+)$/.exec(name);
    const personRule = person ? PERSON_RULES[person[2]!] : undefined;
    if (person && personRule) {
      const teacher = person[1]!.startsWith('Teacher');
      const type = personRule.type === 'gaps' ? (teacher ? 'teacher.maxGaps' : 'class.noGaps') : `${teacher ? 'teacher' : 'class'}.${personRule.type}`;
      if ((teacher && personRule.type === 'startBy') || (!teacher && personRule.type === 'maxDays')) skip();
      else if (person[1] === 'Teacher') {
        const t = text(c, 'Teacher_Name') || text(c, 'Teacher');
        if (teacherIds.has(t)) addRule(c, type, personRule.params(c), { teacherIds: [teacherIds.get(t)] });
      } else if (person[1] === 'StudentsSet') {
        const a = audienceOf.get(text(c, 'Students') || text(c, 'Students_Name'));
        if (!a) skip();
        else {
          if (a.groupId) notes.add('changed', `${name} for a group, now for its whole class`);
          addRule(c, type, personRule.params(c), { classIds: [a.classId] });
        }
      } else addRule(c, type, personRule.params(c));
      continue;
    }

    switch (name) {
      case 'BreakTimes':
        for (const x of [...teachers, ...classes]) x.blocked = [...(x.blocked ?? []), ...slotList(c)];
        break;
      case 'TeacherNotAvailableTimes': {
        const t = teachers.find((x) => x.name === (text(c, 'Teacher') || text(c, 'Teacher_Name')));
        if (t) t.blocked = [...(t.blocked ?? []), ...slotList(c)];
        break;
      }
      case 'RoomNotAvailableTimes': {
        const r = rooms.find((x) => x.name === text(c, 'Room'));
        if (r) r.blocked = [...(r.blocked ?? []), ...slotList(c)];
        break;
      }
      case 'StudentsSetNotAvailableTimes': {
        const a = audienceOf.get(text(c, 'Students'));
        const cls = classes.find((x) => x.id === a?.classId);
        const target = a?.groupId ? cls?.groups?.find((g) => g.id === a.groupId) : cls;
        if (target) target.blocked = [...(target.blocked ?? []), ...slotList(c)];
        break;
      }
      case 'MinDaysBetweenActivities': {
        const inLesson = new Set(ids.map((id) => activities.get(id)!.lessonId));
        const days = num(c, 'MinDays');
        if (days < 1) break;
        if (inLesson.size === 1) {
          const id = [...inLesson][0]!;
          addRule(c, 'lesson.spread', { days }, blocksOf(id, ids.map((x) => activities.get(x)!.block)));
        } else if (days === 1) {
          addRule(c, 'lessons.notOnSameDay', {}, { lessonIds: [...inLesson] });
          for (const id of inLesson)
            if (ids.filter((x) => activities.get(x)!.lessonId === id).length > 1) addRule(c, 'lesson.spread', { days }, { lessonIds: [id] });
        } else skip();
        break;
      }
      case 'ActivitiesSameStartingTime': {
        const list = ids.map((id) => activities.get(id)!);
        const blocks = new Set(list.map((a) => a.block));
        const key = [...new Set(list.map((a) => a.lessonId))].sort();
        if (blocks.size !== 1 || key.length !== list.length) {
          skip();
          break;
        }
        const entry = sameTime.get(key.join()) ?? { lessons: key, blocks: new Set<number>(), node: c };
        entry.blocks.add(list[0]!.block);
        sameTime.set(key.join(), entry);
        break;
      }
      case 'ActivitiesNotOverlapping':
        addRule(c, 'lessons.notAtSameTime', {}, { lessonIds: [...new Set(ids.map((id) => activities.get(id)!.lessonId))] });
        break;
      case 'ActivityPreferredStartingTime': {
        const a = activities.get(text(c, 'Activity_Id'));
        const d = dayIndex.get(text(c, 'Preferred_Day') || text(c, 'Day'));
        const h = hourIndex.get(text(c, 'Preferred_Hour') || text(c, 'Hour'));
        if (!a) break;
        if (d === undefined || h === undefined) {
          skip();
          break;
        }
        if (h + a.length > hourNames.length || plan.some((p) => p.lessonId === a.lessonId && p.block === a.block)) break;
        const locked = Number(text(c, 'Weight_Percentage') || 100) >= 100 && text(c, 'Permanently_Locked') !== 'false';
        plan.push({ lessonId: a.lessonId, block: a.block, day: d, period: h, ...(locked ? { locked: true } : {}) });
        break;
      }
      case 'ActivityPreferredStartingTimes':
      case 'ActivityPreferredTimeSlots': {
        const a = activities.get(text(c, 'Activity_Id'));
        if (!a) break;
        const s = slotList(c);
        addRule(c, 'lesson.onlyAt', { slots: name.endsWith('Slots') ? s : covers(s, a.length) }, blocksOf(a.lessonId, [a.block]));
        break;
      }
      case 'ActivitiesPreferredStartingTimes':
      case 'ActivitiesPreferredTimeSlots':
      case 'SubactivitiesPreferredStartingTimes':
      case 'SubactivitiesPreferredTimeSlots': {
        const who = text(c, 'Teacher_Name') || text(c, 'Teacher');
        const students = text(c, 'Students_Name') || text(c, 'Students');
        const subject = text(c, 'Subject_Name') || text(c, 'Subject');
        const tag = text(c, 'Activity_Tag_Name') || text(c, 'Activity_Tag');
        const component = name.startsWith('Sub') ? num(c, 'Component_Number') - 1 : -1;
        const length = num(c, 'Duration');
        const matches = (a: FetActivity): boolean =>
          (!who || a.teachers.includes(who)) && (!students || a.students.includes(students)) && (!subject || a.subject === subject) && (!tag || a.tags.includes(tag)) &&
          (component < 0 || a.block === component) && (!length || a.length === length);
        const s = slotList(c);
        for (const id of lessonsWhere(matches)) {
          const hit = ofLesson.get(id)!.filter(matches);
          const slots = name.endsWith('Slots') ? s : covers(s, Math.max(...hit.map((a) => a.length)));
          addRule(c, 'lesson.onlyAt', { slots }, blocksOf(id, hit.map((a) => a.block)));
        }
        break;
      }
      case 'ActivitiesOccupyMaxDifferentRooms': {
        const inLesson = new Set(ids.map((id) => activities.get(id)!.lessonId));
        if (inLesson.size === 1) addRule(c, 'lesson.sameRoom', { max: num(c, 'Max_Number_of_Different_Rooms') || 1 }, { lessonIds: [...inLesson] });
        else skip();
        break;
      }
      case 'SubjectPreferredRoom':
      case 'SubjectPreferredRooms':
        setRooms(roomsIn(c), (a) => a.subject === text(c, 'Subject'), false);
        break;
      case 'ActivityTagPreferredRoom':
      case 'ActivityTagPreferredRooms':
        setRooms(roomsIn(c), (a) => a.tags.includes(text(c, 'Activity_Tag')), false);
        break;
      case 'SubjectActivityTagPreferredRoom':
      case 'SubjectActivityTagPreferredRooms':
        setRooms(roomsIn(c), (a) => a.subject === text(c, 'Subject') && a.tags.includes(text(c, 'Activity_Tag')), true);
        break;
      case 'ActivityPreferredRoom':
      case 'ActivityPreferredRooms':
        setRooms(roomsIn(c), (a) => a.id === text(c, 'Activity_Id'), true);
        break;
      case 'StudentsSetHomeRoom':
      case 'StudentsSetHomeRooms': {
        const a = audienceOf.get(text(c, 'Students'));
        const cls = classes.find((x) => x.id === a?.classId);
        const first = roomsIn(c).find((r) => roomIds.has(r));
        if (cls && first && !a?.groupId) cls.homeRoomId = roomIds.get(first);
        setRooms(roomsIn(c), (x) => x.students.length === 1 && x.students[0] === text(c, 'Students'), false);
        break;
      }
      case 'TeacherHomeRoom':
      case 'TeacherHomeRooms':
        setRooms(roomsIn(c), (a) => a.teachers[0] === text(c, 'Teacher'), false);
        break;
      default:
        skip();
    }
  }
  for (const l of lessons) {
    const own = ofLesson.get(l.id)!.map((a) => roomsOf.get(a) ?? []);
    if (own.every((r) => r.join() === own[0]!.join())) {
      if (own[0]!.length) l.roomIds = own[0]!;
    } else l.blockRoomIds = Object.fromEntries(own.map((r, i) => [i, r]));
  }
  for (const s of sameTime.values()) {
    const complete = s.lessons.every((id) => ofLesson.get(id)!.length === s.blocks.size);
    if (complete) addRule(s.node, 'lessons.sameTime', {}, { lessonIds: s.lessons });
    else for (let i = 0; i < s.blocks.size; i++) notes.add('skipped', 'ActivitiesSameStartingTime for part of a lesson');
  }

  const school: School = {
    format: 'bellwerk',
    version: 1,
    name: text(root, 'Institution_Name') || 'FET import',
    days: dayNames.map((name, i) => ({ name, ...(dayNames.length <= 7 ? { weekday: i + 1 } : {}) })),
    periods: hourNames.map((name) => {
      const times = /^(\d{1,2}[:.]\d{2})(?:\s*[-–]\s*(\d{1,2}[:.]\d{2}))?$/.exec(name);
      const clean = (t: string): string => t.replace('.', ':').padStart(5, '0');
      return { name, ...(times ? { start: clean(times[1]!) } : {}), ...(times?.[2] ? { end: clean(times[2]) } : {}) };
    }),
    subjects,
    teachers,
    classes,
    rooms,
    lessons,
    rules,
    plan,
  };
  return { school, notes: notes.list() };
}
