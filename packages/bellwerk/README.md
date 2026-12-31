# bellwerk

Open source school timetabling: plans the week, explains why something doesn't fit, finds substitutes, and reads FET and Untis files. No dependencies. Runs in Node.js 22.12 or newer and in browsers. [Try the app in your browser](https://deepreturn.github.io/bellwerk/).

```sh
npx bellwerk demo -o school.json
npx bellwerk solve school.json -o planned.json
npx bellwerk export planned.json -o timetables.html
npx bellwerk            # all commands
```

```ts
import { checkPlan, demoSchool, diagnose, moveOptions, proposeCovers, solve } from 'bellwerk';

const school = demoSchool();
const { plan, unplaced } = await solve(school, { timeMs: 10_000 });
const planned = { ...school, plan };

checkPlan(planned);                              // clashes and broken rules
diagnose(school);                                // reasons why no plan can work
moveOptions(planned, school.lessons[0]!.id, 0);  // where a lesson can go, and what stands in the way
```

To let a page stay responsive, use the `Solver` class in a worker and call `run(100)` until it returns `true`.

This is a first version, and no school has planned a real year with it yet. The app, the file format and the guide for new rules are in the [main repository](https://github.com/DeepReturn/bellwerk).

MIT. Untis is a trademark of Untis GmbH. This project has no connection to it.
