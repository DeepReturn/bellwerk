# File format

A school is one JSON file in UTF-8. The types with all optional fields are in [`model.ts`](../packages/bellwerk/src/model.ts). `bellwerk check` reports what is wrong with a file.

```json
{
  "format": "bellwerk",
  "version": 1,
  "name": "Lindenhof School",
  "days": [{ "name": "Monday", "weekday": 1 }, { "name": "Tuesday", "weekday": 2 }],
  "periods": [
    { "name": "1", "start": "07:45", "end": "08:30" },
    { "name": "2", "start": "08:35", "end": "09:20", "breakAfter": true }
  ],
  "subjects": [{ "id": "ma", "name": "Mathematics" }],
  "teachers": [{ "id": "frei", "name": "Anna Frei", "subjectIds": ["ma"], "blocked": [[1, 0]] }],
  "classes": [{ "id": "7a", "name": "7a" }],
  "rooms": [{ "id": "101", "name": "Room 101" }],
  "lessons": [
    { "id": "l1", "subjectId": "ma", "teacherIds": ["frei"], "audience": [{ "classId": "7a" }], "blocks": [1, 1], "roomIds": ["101"] }
  ],
  "rules": [{ "id": "r1", "type": "class.noGaps", "required": true, "params": { "max": 0 } }],
  "plan": [{ "lessonId": "l1", "block": 0, "day": 0, "period": 0, "roomId": "101" }]
}
```

- **Times** are `[day, period]`, both counted from 0. `blocked` lists times that are never possible.
- **Lessons** have `blocks`, the length of each weekly block: `[2, 1, 1]` is one double and two single periods. Any one of the `roomIds` will do, and the first is preferred. `blockRoomIds` gives single blocks their own rooms: `{ "0": ["lab"] }` puts the first block in the lab. `week` is `"A"` or `"B"` for lessons every other week.
- **Groups** belong to a class. Groups with the same `division` share no students and can have lessons at the same time. Groups of different divisions cannot. `cohorts` covers schools where that is too simple.
- **Rules** have a `type` from `bellwerk rules`. `on` limits a rule to teachers, classes, subjects or lessons. `blocks` narrows it to some blocks of each lesson, and `blocksOf` does the same for single lessons: `"on": { "lessonIds": ["math", "pe"], "blocksOf": { "math": [1] } }` means the second block of `math` and all of `pe`. A rule is a wish with a `weight` from 1 to 10 unless `required` is true. `"disabled": true` switches it off.
- **`plan`** holds the result. The planner never moves an entry with `"locked": true`.
- **`dutyPosts`** are places that need someone during a break: `{ "id": "yard", "name": "School yard", "after": 1, "people": 2 }` is the break after the second period. `days` limits a post to some days, counted from 0. `duties` says who does it on which day, and `dutyCovers` who takes over on a date.
- **Teachers** can have a `target`, the periods a week they are employed for, and `maxDuties`.
- **`holidays`** are days without school: `{ "name": "Ski week", "from": "2027-02-08", "to": "2027-02-12" }`. Both dates are included. There are no lessons, substitutions or duties on these days, also in exported calendars. A and B weeks keep alternating through them.
- **`absences` and `covers`** hold sick calls and what happens to the lessons on that date. An absence runs from `firstPeriod` on its first day to `lastPeriod` on its last day, both counted from 0; the days between are whole days.
