// Drives the built app in a real browser. Needs `npm run build` first and the "playwright" package.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { emptySchool, exportPhoneHtml } from 'bellwerk';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const server = await preview({ root, preview: { port: 0 } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();
const shots = process.env.SHOTS;

let failed = 0;
async function test(name, run, { address = url, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 }, locale: 'en-GB', acceptDownloads: true, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  try {
    await page.goto(address);
    await run(page);
    assert.deepEqual(errors, []);
    console.log(`ok    ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n${e.stack}`);
    if (shots) await page.screenshot({ path: `${shots}/fail-${failed}.png` });
  }
  await context.close();
}

const status = (page) => page.getByTestId('status');
const nav = (page, name) => page.getByRole('navigation').getByRole('button', { name }).click();
const kept = 'No clashes, all required rules kept';
async function planDemo(page) {
  await page.getByRole('button', { name: 'Open the example school' }).click();
  await page.getByRole('button', { name: 'Plan timetable' }).click();
  await status(page).filter({ hasText: kept }).waitFor({ timeout: 40_000 });
  // The status turns green only after the planner has handed over its result.
  await page.getByRole('button', { name: 'Improve plan' }).waitFor({ timeout: 40_000 });
}

await Promise.all([
  test('plans the example, moves a lesson, undoes it and keeps it after a reload', async (page) => {
    await planDemo(page);
    if (shots) await page.screenshot({ path: `${shots}/timetable.png` });
    const card = page.locator('.stack .card').first();
    await card.click();
    await page.getByRole('button', { name: 'Take out' }).click();
    await status(page).filter({ hasText: '1 not placed' }).waitFor();
    await page.locator('.tray .card').click();
    await page.locator('.slot.good .target, .slot.warn .target').first().click();
    assert.equal(await page.locator('.tray').count(), 0);
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.getByRole('button', { name: 'Undo' }).click();
    await status(page).filter({ hasText: kept }).waitFor();
    await page.waitForTimeout(600);
    await page.reload();
    await status(page).filter({ hasText: kept }).waitFor();
  }),
  test('drags a lesson to another time', async (page) => {
    await planDemo(page);
    const card = page.locator('.stack .card').first();
    const label = await card.innerText();
    await card.click();
    const target = page.locator('.slot.warn .target, .slot.good .target').last();
    const box = await target.boundingBox();
    await page.keyboard.press('Escape');
    const from = await card.boundingBox();
    await page.mouse.move(from.x + 20, from.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + 30, box.y + 20, { steps: 12 });
    await page.mouse.up();
    const moved = page.locator('.stack .card', { hasText: label.split('\n')[0] });
    const tops = await moved.evaluateAll((list) => list.map((x) => Math.round(x.getBoundingClientRect().top)));
    assert.ok(tops.some((y) => Math.abs(y - box.y) < 8), `card is not at the target: ${tops} vs ${box.y}`);
  }),
  test('finds substitutes and prints the list', async (page) => {
    await planDemo(page);
    await nav(page, 'Substitutions');
    await page.getByLabel('Date', { exact: true }).fill('2027-01-05');
    await page.getByLabel('Name').selectOption({ label: 'Beat Keller' });
    await page.getByRole('button', { name: 'Add absence' }).click();
    assert.ok((await page.locator('.chip.bad', { hasText: 'Open' }).count()) > 0);
    await page.getByRole('button', { name: 'Fill in proposals' }).click();
    assert.equal(await page.locator('.chip.bad', { hasText: 'Open' }).count(), 0);
    if (shots) { await page.getByRole('button', { name: 'Change' }).first().click(); await page.screenshot({ path: `${shots}/substitutions.png` }); }
    // The day before the absence, whenever this test runs. Planning again must ask first.
    await page.evaluate(() => { Date.prototype.toLocaleDateString = () => '2027-01-04'; window.confirm = (m) => { window.asked = m; return false; }; });
    await page.getByRole('button', { name: 'Plan timetable' }).click();
    assert.match(await page.evaluate(() => window.asked), /substitutions are entered/);
    const [popup] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('button', { name: 'Print list' }).click()]);
    await popup.waitForLoadState();
    assert.match(await popup.locator('body').innerText(), /Beat Keller/);
    // Taking back the absence takes back what was decided only for it, a cancelled lesson too.
    await page.getByRole('button', { name: 'Change' }).first().click();
    await page.getByRole('button', { name: 'Cancel lesson' }).click();
    await page.getByRole('button', { name: 'Remove Beat Keller' }).click();
    await page.getByRole('button', { name: 'Remove Beat Keller' }).waitFor({ state: 'detached' });
    assert.deepEqual(await page.locator('.rows li').allInnerTexts(), []);
  }),
  test('enters holidays, which have no substitutions', async (page) => {
    await planDemo(page);
    await nav(page, 'Files');
    const form = page.locator('.add-form');
    await form.getByLabel('Name').fill('Ski week');
    await form.getByLabel('From').fill('2027-02-08');
    await form.getByLabel('To').fill('2027-02-12');
    await form.getByRole('button', { name: 'Add' }).click();
    await page.getByText('8 Feb 2027 – 12 Feb 2027').waitFor();
    if (shots) await page.screenshot({ path: `${shots}/holidays.png`, fullPage: true });
    await nav(page, 'Substitutions');
    await page.getByLabel('Date', { exact: true }).fill('2027-02-12');
    await page.getByText('No school on this day.').waitFor();
    await nav(page, 'Files');
    await page.getByRole('button', { name: 'Remove Ski week' }).click();
    await nav(page, 'Substitutions');
    await page.getByLabel('Date', { exact: true }).fill('2027-02-12');
    await page.getByRole('button', { name: 'Add absence' }).waitFor();
  }),
  test('shares out break duties, replaces an absent teacher and sets targets', async (page) => {
    await planDemo(page);
    await nav(page, 'Break duty');
    await page.getByRole('button', { name: 'Share out open duties' }).click();
    await page.getByText('All duties taken').waitFor();
    if (shots) await page.screenshot({ path: `${shots}/duties.png` });
    // Clear one place by hand and fill it again.
    const seat = page.getByLabel('Entrance hall Monday');
    const who = await seat.locator('option:checked').innerText();
    await seat.selectOption('');
    await page.getByText('1 still open').waitFor();
    await page.getByRole('button', { name: 'Share out open duties' }).click();
    await page.getByText('All duties taken').waitFor();
    const now = await seat.locator('option:checked').innerText();
    assert.ok(who && now);
    await page.getByRole('button', { name: 'Add place' }).click();
    await page.getByLabel('Name', { exact: true }).last().fill('Library');
    await page.getByText(/still open/).waitFor();

    await nav(page, 'Substitutions');
    await page.getByLabel('Date', { exact: true }).fill('2027-01-04');
    await page.getByLabel('Name').selectOption({ label: now });
    await page.getByRole('button', { name: 'Add absence' }).click();
    const instead = page.getByLabel(`Entrance hall instead of ${now}`);
    assert.equal(await instead.inputValue(), '');
    await page.getByRole('button', { name: 'Fill in proposals' }).click();
    assert.notEqual(await instead.inputValue(), '');

    await nav(page, 'Staff');
    await page.getByLabel('Target Anna Frei').fill('20');
    const row = page.getByRole('row', { name: /Anna Frei/ });
    const periods = Number(await row.locator('td').first().innerText());
    assert.equal(await row.locator('.chip').innerText(), `${periods > 20 ? '+' : ''}${periods - 20}`);
    if (shots) await page.screenshot({ path: `${shots}/staff.png` });
  }),
  ...[
    ['fr', 'Ouvrir l’école d’exemple', 'Lundi', ['École', 'Règles', 'Surveillance', 'Remplacements', 'Personnel', 'Fichiers']],
    ['it', 'Apri la scuola di esempio', 'Lunedì', ['Scuola', 'Regole', 'Sorveglianza', 'Sostituzioni', 'Personale', 'File']],
  ].map(([language, open, monday, pages]) =>
    test(`speaks "${language}" on every page`, async (page) => {
      await page.getByLabel('Language').selectOption(language);
      await page.getByRole('button', { name: open }).click();
      await page.getByText(monday, { exact: true }).first().waitFor();
      for (const name of pages) {
        await page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
        assert.doesNotMatch(await page.locator('main').innerText(), /undefined|\{\w+\}/);
      }
    }),
  ),
  test('shows recurring break duties only in the selected teacher timetable', async (page) => {
    // No personal data: a small school with duties before, between and after lessons.
    const school = {
      format: 'bellwerk', version: 1, name: 'Duty fixture',
      days: [{ name: 'Monday', weekday: 1 }, { name: 'Tuesday', weekday: 2 }],
      periods: [{ name: '1', start: '08:00', end: '08:45', breakAfter: true }, { name: '2', start: '09:00', end: '09:45' }, { name: '3', start: '09:45', end: '10:30' }],
      teachers: [{ id: 'a', name: 'Teacher A' }, { id: 'b', name: 'Teacher B' }, { id: 'c', name: 'Teacher C' }],
      classes: [{ id: 'class', name: 'Class 1' }], rooms: [{ id: 'room', name: 'Room 1' }],
      subjects: [{ id: 'math', name: 'Math' }],
      lessons: [
        { id: 'first', subjectId: 'math', teacherIds: ['a'], audience: [{ classId: 'class' }], blocks: [1], roomIds: ['room'], week: 'A' },
        { id: 'double', subjectId: 'math', teacherIds: ['a'], audience: [{ classId: 'class' }], blocks: [2], roomIds: ['room'] },
      ],
      plan: [{ lessonId: 'first', block: 0, day: 0, period: 0, roomId: 'room' }, { lessonId: 'double', block: 0, day: 0, period: 1, roomId: 'room' }],
      rules: [],
      dutyPosts: [
        { id: 'gate', name: 'Gate', after: -1 },
        { id: 'hall', name: 'Hall', after: 0 },
        { id: 'yard', name: 'Yard', after: 0 },
        { id: 'last', name: 'Library', after: 2 },
        { id: 'other', name: 'Office', after: 0 },
      ],
      duties: [
        { teacherId: 'a', postId: 'gate', day: 0 },
        { teacherId: 'a', postId: 'hall', day: 0 },
        { teacherId: 'a', postId: 'yard', day: 0 },
        { teacherId: 'a', postId: 'last', day: 1 },
        { teacherId: 'b', postId: 'other', day: 0 },
      ],
    };
    await page.addInitScript((fixture) => localStorage.setItem('bellwerk.school', JSON.stringify(fixture)), school);
    await page.reload();
    const markers = page.locator('.duty-markers');
    assert.equal(await markers.count(), 0);
    await page.getByRole('tab', { name: 'Teachers' }).click();
    assert.deepEqual(await markers.locator('li').allTextContents(), ['Break duty: Gate', 'Break duty: Hall', 'Break duty: Yard', 'Break duty: Library']);
    const breakRow = markers.filter({ hasText: 'Hall' });
    const first = await page.locator('.stack .card').first().boundingBox();
    const duty = await breakRow.boundingBox();
    const second = await page.locator('.stack .card').last().boundingBox();
    assert.ok(first.y + first.height <= duty.y && duty.y + duty.height <= second.y, 'duty must fit between lesson cards');
    const before = await markers.filter({ hasText: 'Gate' }).boundingBox();
    const after = await markers.filter({ hasText: 'Library' }).boundingBox();
    assert.ok(before.y + before.height <= first.y && second.y + second.height <= after.y);
    if (shots) await page.screenshot({ path: `${shots}/teacher-duties.png` });
    await page.locator('.stack .card').last().click();
    await page.getByRole('button', { name: 'Take out' }).waitFor();
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    assert.equal(await markers.locator('li').count(), 4);
    if (shots) await page.screenshot({ path: `${shots}/teacher-duties-mobile.png` });
    await page.setViewportSize({ width: 1360, height: 860 });
    await page.getByRole('button', { name: 'Week B' }).click();
    assert.equal(await markers.locator('li').count(), 4);
    assert.equal(await page.locator('.stack .card').count(), 1);
    await page.getByRole('button', { name: 'Teacher B' }).click();
    assert.deepEqual(await markers.locator('li').allTextContents(), ['Break duty: Office']);
    await page.getByRole('button', { name: 'Teacher C' }).click();
    assert.equal(await markers.count(), 0);
    await page.getByRole('button', { name: 'Teacher B' }).click();
    await page.getByRole('tab', { name: 'Rooms' }).click();
    assert.equal(await markers.count(), 0);
    await page.getByRole('tab', { name: 'Teachers' }).click();
    assert.deepEqual(await markers.locator('li').allTextContents(), ['Break duty: Office']);
  }),
  test('copies blocked times to all classes and undoes it', async (page) => {
    await page.getByRole('button', { name: 'Open the example school' }).click();
    await nav(page, 'School');
    await page.locator('.side .list').getByRole('button', { name: 'Classes' }).click();
    const row = (i) => page.locator('.rows > li').nth(i);
    await row(0).getByRole('button', { name: 'Details' }).click();
    await row(0).getByRole('button', { name: 'Wednesday 6, free' }).click();
    await row(0).getByRole('button', { name: 'Block these times for all classes too' }).click();
    await row(0).getByText('These times are blocked for all classes.').waitFor();
    await row(1).getByRole('button', { name: 'Details' }).click();
    await row(1).getByRole('button', { name: 'Wednesday 6, blocked' }).waitFor();
    if (shots) await page.screenshot({ path: `${shots}/blocked.png` });
    await page.getByRole('button', { name: 'Undo' }).click();
    await row(1).getByRole('button', { name: 'Wednesday 6, free' }).waitFor();
  }),
  test('moves a double lesson down by one period, by click and by drag', async (page) => {
    const school = {
      format: 'bellwerk', version: 1, name: 'Double fixture',
      days: [{ name: 'Monday', weekday: 1 }], periods: [{ name: '1' }, { name: '2' }, { name: '3' }],
      teachers: [{ id: 'a', name: 'Teacher A' }], classes: [{ id: 'class', name: 'Class 1' }], rooms: [{ id: 'room', name: 'Room 1' }],
      subjects: [{ id: 'math', name: 'Math' }],
      lessons: [{ id: 'double', subjectId: 'math', teacherIds: ['a'], audience: [{ classId: 'class' }], blocks: [2], roomIds: ['room'] }],
      plan: [{ lessonId: 'double', block: 0, day: 0, period: 0, roomId: 'room' }], rules: [],
    };
    await page.addInitScript((fixture) => localStorage.getItem('bellwerk.school') ?? localStorage.setItem('bellwerk.school', JSON.stringify(fixture)), school);
    await page.reload();
    const card = page.locator('.stack .card');
    const start = await card.boundingBox();
    const top = async () => Math.round((await card.boundingBox()).y - start.y);
    await card.click({ position: { x: 20, y: 10 } });
    await card.click({ position: { x: 20, y: 10 } });
    assert.equal(await card.getAttribute('aria-pressed'), 'false', 'a click on the first period deselects');
    assert.equal(await top(), 0);
    await card.click({ position: { x: 20, y: 10 } });
    await card.click({ position: { x: 20, y: start.height * 0.75 } });
    assert.ok(Math.abs(await top() - start.height / 2) < 8, `click did not move the card one period down: ${await top()}`);
    await page.getByRole('button', { name: 'Undo' }).click();
    assert.equal(await top(), 0);
    await page.mouse.move(start.x + 20, start.y + 10);
    await page.mouse.down();
    await page.mouse.move(start.x + 30, start.y + start.height * 0.75, { steps: 12 });
    await page.mouse.up();
    assert.ok(Math.abs(await top() - start.height / 2) < 8, `drag did not move the card one period down: ${await top()}`);
  }),
  test('never loses a school: undo while planning, typing a value again, a broken save', async (page) => {
    await page.getByRole('button', { name: 'Open the example school' }).click();
    await nav(page, 'School');
    await page.locator('.side .list').getByRole('button', { name: 'Lessons' }).click();
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: 'Plan timetable' }).click();
    await page.getByRole('button', { name: 'Stop' }).waitFor();
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.getByRole('button', { name: 'Plan timetable' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Stop' }).count(), 0);
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.getByRole('button', { name: 'Redo' }).click();

    await page.getByRole('button', { name: 'Plan timetable' }).click();
    await page.getByRole('button', { name: 'Improve plan' }).waitFor({ timeout: 40_000 });
    await nav(page, 'School');
    await page.locator('.side .list').getByRole('button', { name: 'Lessons' }).click();
    await page.getByRole('button', { name: 'Edit' }).first().click();
    const field = page.getByLabel('Periods per week');
    const before = await field.inputValue();
    await field.fill('');
    await field.pressSequentially(before);
    await field.press('Tab');
    await status(page).filter({ hasText: kept }).waitFor();

    await page.locator('.side .list').getByRole('button', { name: 'Teachers' }).click();
    await page.getByLabel('Search').fill('Keller');
    await page.getByLabel('Name', { exact: true }).fill('');
    await page.getByLabel('Name', { exact: true }).pressSequentially('Beat Moser');
    assert.equal(await page.getByLabel('Name', { exact: true }).inputValue(), 'Beat Moser');

    await nav(page, 'Files');
    await page.waitForTimeout(600);
    await page.evaluate(() => localStorage.setItem('bellwerk.school', '{"name":"Old"}'));
    await page.reload();
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('alert').getByRole('button').click()]);
    assert.equal(await readFile(await file.path(), 'utf8'), '{"name":"Old"}');
  }),
  test('builds a small school by hand', async (page) => {
    await page.getByRole('button', { name: 'Start empty' }).click();
    const list = page.locator('.side .list');
    for (const [section, name] of [['Subjects', 'Maths'], ['Classes', '1a'], ['Teachers', 'Ann'], ['Rooms', 'R1']]) {
      await list.getByRole('button', { name: section }).click();
      await page.getByRole('button', { name: 'Add', exact: true }).click();
      await page.getByLabel('Name', { exact: true }).last().fill(name);
    }
    await list.getByRole('button', { name: 'Teachers' }).click();
    await page.getByRole('button', { name: 'Details' }).click();
    await page.getByRole('button', { name: 'Monday 1, free' }).click();
    await page.getByRole('button', { name: 'Monday 1, blocked' }).waitFor();
    await list.getByRole('button', { name: 'Lessons' }).click();
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByLabel('Periods per week').fill('1x2');
    await page.getByLabel('Periods per week').press('Enter');
    await page.getByText('1x2', { exact: true }).waitFor();
    await page.getByLabel('Periods per week').fill('2+1+1');
    for (const name of ['1a', 'Ann', 'R1']) await page.locator('.pick-list').getByText(name, { exact: true }).click();
    await page.getByRole('button', { name: 'Plan timetable' }).click();
    await status(page).filter({ hasText: kept }).waitFor({ timeout: 30_000 });
    assert.equal(await page.locator('.stack .card').count(), 3);
    await nav(page, 'Rules');
    await page.getByLabel('Add rule').selectOption({ label: 'Working days, at most' });
    await page.getByRole('spinbutton', { name: 'At most' }).last().fill('1');
    await page.locator('.chip.warn', { hasText: 'broken' }).waitFor();
    if (shots) await page.screenshot({ path: `${shots}/rules.png` });
  }),
  test('imports Untis and FET files, reports errors and exports', async (page) => {
    await page.locator('input[type=file]').setInputFiles({ name: 'broken.fet', mimeType: 'text/xml', buffer: Buffer.from('<fet>') });
    await page.getByRole('alert').waitFor();
    await page.locator('input[type=file]').setInputFiles({ name: 'lessons.xlsx', mimeType: 'application/zip', buffer: Buffer.from('PK') });
    await page.getByRole('alert').filter({ hasText: 'save the table as CSV' }).waitFor();
    await page.locator('input[type=file]').setInputFiles([
      { name: 'GPU002.TXT', mimeType: 'text/plain', buffer: Buffer.from('1,3,3,3,"7a","M\xfcL","Ma","101"\r\n', 'latin1') },
      { name: 'GPU001.TXT', mimeType: 'text/plain', buffer: Buffer.from('1,"7a","M\xfcL","Ma","101",1,1\r\n1,"7a","M\xfcL","Ma","101",2,1\r\n1,"7a","M\xfcL","Ma","101",3,1\r\n', 'latin1') },
    ]);
    await page.getByText('1 classes, 1 teachers and 1 lessons read.').waitFor();
    await status(page).filter({ hasText: kept }).waitFor();
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Untis format GPU001' }).click()]);
    assert.match(await readFile(await file.path(), 'utf8'), /^1,"7a","MüL","Ma","101",1,1/);
  }),
  test('works in German on a phone', async (page) => {
    await page.getByLabel('Language').selectOption('de');
    await page.getByRole('button', { name: 'Beispielschule öffnen' }).click();
    await page.getByRole('button', { name: 'Stundenplan berechnen' }).waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 0, `page is ${overflow}px too wide`);
    for (const width of [1360, 900]) {
      await page.setViewportSize({ width, height: 860 });
      assert.ok(await page.getByRole('tablist').evaluate((x) => x.scrollWidth <= x.clientWidth), `tabs are cut off at ${width}px`);
    }
  }, { viewport: { width: 390, height: 844 } }),
  test('publishes a page for phones with substitutions', async (page) => {
    // A Monday morning, so that the day has lessons ahead.
    await page.clock.setFixedTime(new Date('2027-01-04T06:00:00'));
    await planDemo(page);
    await nav(page, 'Substitutions');
    await page.getByLabel('Name').selectOption({ label: 'Beat Keller' });
    await page.getByRole('button', { name: 'Add absence' }).click();
    await page.getByRole('button', { name: 'Fill in proposals' }).click();
    const helper = (await page.locator('.rows .line .grow', { hasText: 'instead of Beat Keller' }).first().innerText()).split(' instead of ')[0];
    await nav(page, 'Files');
    const save = async () => {
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save page for phones' }).click()]);
      return readFile(await file.path(), 'utf8');
    };
    const html = await save();
    await page.getByLabel('Teachers can look up their own timetable').uncheck();
    const withoutTeachers = await save();

    const context = await browser.newContext({ viewport: { width: 360, height: 740 }, locale: 'en-GB', deviceScaleFactor: 2 });
    const phone = await context.newPage();
    phone.setDefaultTimeout(10_000);
    const errors = [];
    const asked = [];
    phone.on('pageerror', (e) => errors.push(e.message));
    phone.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    phone.on('request', (r) => asked.push(r.url()));
    let served = html;
    const address = 'https://school.example/phone.html';
    await phone.route('**', (r) => r.fulfill({ contentType: 'text/html', body: served }));
    await phone.clock.setFixedTime(new Date('2027-01-04T06:00:00'));
    const fits = async () => {
      const over = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(over <= 0, `phone page is ${over}px too wide`);
    };
    await phone.goto(address);
    await fits();

    await phone.getByLabel('Search').fill('keller');
    await phone.getByRole('button', { name: 'Beat Keller' }).click();
    await phone.getByRole('heading', { name: 'Today, Monday' }).waitFor();
    assert.ok((await phone.locator('.card.off').count()) > 0);
    await phone.goto(`${address}#teacher=${encodeURIComponent(helper)}`);
    await phone.getByRole('heading', { name: helper }).waitFor();
    await phone.locator('.chip', { hasText: 'Substitution' }).first().waitFor();

    if (shots) {
      await phone.goto(`${address}#class=7b`);
      await phone.locator('.chip').first().waitFor();
      await phone.screenshot({ path: `${shots}/phone.png` });
    }

    // In the holidays the page says so and opens on the next school day.
    const teaching = served;
    served = teaching.replace('"holidays":[]', '"holidays":[{"name":"Ski week","from":"2027-01-04","to":"2027-01-08"}]');
    assert.notEqual(served, teaching);
    await phone.goto('about:blank');
    await phone.goto(`${address}#class=7a`);
    await phone.getByRole('heading', { name: 'Monday 11 January' }).waitFor();
    await phone.getByRole('button', { name: 'Previous week' }).click();
    await phone.getByText('Ski week').waitFor();
    served = teaching;
    await phone.goto('about:blank');

    // The choice is still there the next time, and groups can be turned off.
    await phone.goto(`${address}#class=7a`);
    await phone.goto(address);
    await phone.getByRole('heading', { name: '7a', exact: true }).waitFor();
    await phone.getByRole('button', { name: 'Week', exact: true }).click();
    await fits();
    const cells = await phone.locator('.cell').count();
    await phone.getByText('My groups').click();
    await phone.getByRole('button', { name: 'Latin', exact: true }).click();
    assert.ok((await phone.locator('.cell').count()) < cells);

    // A page that stays open finds a newer version at its own address.
    await phone.clock.setFixedTime(new Date('2027-01-04T07:00:00'));
    served = withoutTeachers.replace(/"made":\d+/, `"made":${Date.parse('2027-01-04T06:30:00')}`);
    await Promise.all([phone.waitForEvent('load'), phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))]);
    // A cache that keeps answering with an old page must not make it reload forever.
    let loads = 0;
    phone.on('load', () => loads++);
    const old = served;
    const newer = served.replace(/"made":\d+/, `"made":${Date.parse('2027-01-04T07:30:00')}`);
    await phone.route('**', (r) => r.fulfill({ contentType: 'text/html', body: r.request().isNavigationRequest() ? old : newer }));
    await phone.reload();
    await phone.waitForTimeout(1000);
    assert.ok(loads <= 2, `loaded ${loads} times`);
    await phone.getByRole('button', { name: 'Change', exact: true }).click();
    await phone.getByRole('button', { name: '7a', exact: true }).waitFor();
    assert.equal(await phone.getByRole('button', { name: 'Beat Keller' }).count(), 0);
    assert.ok(asked.every((u) => u.startsWith(address)), `asked other addresses: ${asked}`);
    assert.deepEqual(errors, []);
    await context.close();
  }),
  test('keeps the phone page usable with a keyboard, damaged data and odd days', async (page) => {
    const school = {
      ...emptySchool('Small'),
      periods: [{ name: '1', start: '8:00', end: '8:45' }, { name: '2', start: '9:00', end: '9:45' }],
      subjects: [{ id: 'ma', name: 'Maths' }], classes: [{ id: '1a', name: '1a' }], teachers: [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }],
      lessons: [{ id: 'l', subjectId: 'ma', teacherIds: ['a'], audience: [{ classId: '1a' }], blocks: [1, 1] }],
      plan: [{ lessonId: 'l', block: 0, day: 0, period: 0 }, { lessonId: 'l', block: 1, day: 2, period: 0 }],
      dutyPosts: [{ id: 'yard', name: 'Yard', after: 0 }], duties: [{ postId: 'yard', day: 0, teacherId: 'b' }],
    };
    const now = new Date('2027-01-04T07:00:00');
    await page.route('https://school.example/**', (r) => r.fulfill({ contentType: 'text/html', body: exportPhoneHtml(school, { now }) }));
    const open = async (time, hash) => {
      await page.clock.setFixedTime(new Date(`2027-01-04T${time}:00`));
      await page.goto('about:blank');
      await page.goto(`https://school.example/#${hash}`);
    };
    // A day with only a break duty counts, and a lesson that ended at 8:45 is over at 15:00.
    await open('07:00', 'teacher=Ben');
    await page.getByRole('heading', { name: 'Today, Monday' }).waitFor();
    await open('15:00', 'class=1a');
    await page.getByRole('heading', { name: 'Wednesday 6 January' }).waitFor();

    const focused = () => page.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent);
    await page.getByRole('button', { name: 'Next week' }).press('Enter');
    assert.equal(await focused(), 'Next week');
    await page.getByRole('button', { name: 'Week', exact: true }).press('Enter');
    assert.equal(await focused(), 'Week');
    await page.locator('.col button').first().press('Enter');
    assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'BODY');

    for (const saved of ['5', '"x"', '{"hidden":{"1a":5}}', '{"hidden":"x","me":7}']) {
      await page.evaluate((value) => localStorage.setItem('bellwerk.phone.Small', value), saved);
      await open('07:00', 'class=1a');
      await page.getByText('Maths').waitFor();
    }
  }),
  test('runs from the single file without a server', planDemo, { address: new URL('../dist/bellwerk.html', import.meta.url).href, offline: true }),
]);

await browser.close();
await server.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
