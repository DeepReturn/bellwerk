import { canPublish, decodeText, demoSchool, emptySchool, exportGpu001, exportHtml, exportIcs, exportPhoneHtml, importFet, importLessonCsv, importUntis, isUntisFile, lessonTemplate, parseSchool, planCsv, schoolProblems, stringifySchool, type ImportNote, type ImportResult, type School } from 'bellwerk';
import { useRef, useState } from 'react';
import { useI18n, type I18n } from './i18n';
import { currentSchool, download, fileName, printPage, update } from './store';

export interface Importer {
  read: (files: FileList | null) => Promise<void>;
  error: string | undefined;
  result: { school: School; notes: ImportNote[] } | undefined;
}

async function readFiles(files: File[], { t, m }: I18n): Promise<ImportResult> {
  if (files.some((file) => /\.(xlsx?|xlsm|ods|numbers)$/i.test(file.name))) throw new Error(t.excelFile);
  const texts = await Promise.all(files.map(async (file) => ({ name: file.name, text: decodeText(new Uint8Array(await file.arrayBuffer())) })));
  const untis = texts.filter((x) => isUntisFile(x.name));
  if (untis.length) return importUntis(untis, m);
  const [first] = texts;
  if (!first) throw new Error('No file');
  if (/\.fet$/i.test(first.name)) return importFet(first.text, m);
  if (/\.json$/i.test(first.name)) return { school: parseSchool(first.text, m), notes: [] };
  return importLessonCsv(first.text, emptySchool(m.newSchool, m.weekdays), m);
}

export function useImporter(i18n: I18n, onDone: () => void): Importer {
  const { t, f } = i18n;
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<Importer['result']>();
  return {
    error,
    result,
    async read(files) {
      const list = [...(files ?? [])];
      if (!list.length) return;
      setError(undefined);
      try {
        const next = await readFiles(list, i18n);
        const problems = schoolProblems(next.school, i18n.m);
        if (problems.length) throw new Error(problems.slice(0, 5).join('\n'));
        const now = currentSchool();
        if (now?.lessons.length && !window.confirm(f(t.replaceAsk, { name: now.name }))) return;
        update(next.school);
        setResult(next);
        onDone();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
  };
}

export function FilesPage({ school, importer, onNew }: { school: School; importer: Importer; onNew: () => void }) {
  const i18n = useI18n();
  const { t, f, d, m, language } = i18n;
  const input = useRef<HTMLInputElement>(null);
  const [who, setWho] = useState('');
  const [withTeachers, setWithTeachers] = useState(() => localStorage.getItem('bellwerk.phone.teachers') !== 'no');
  const base = fileName(school);
  const phoneReady = school.plan.length > 0 && canPublish(school);
  const phonePage = (): string => exportPhoneHtml(school, { messages: m, language, teachers: withTeachers });
  const calendarReady = !!school.termStart && !!school.termEnd && school.termStart <= school.termEnd && school.periods.every((p) => p.start && p.end);
  const replace = (next: () => void): void => void ((!school.lessons.length || window.confirm(f(t.replaceAsk, { name: school.name }))) && next());
  const setDate = (key: 'termStart' | 'termEnd' | 'weekAStart', value: string): void => void (value.length <= 10 && update((s) => { const { [key]: _, ...rest } = s; return value ? { ...rest, [key]: value } : rest; }));
  return (
    <div className="narrow-page files">
      <section>
        <h2>{t.openFile}</h2>
        <div className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void importer.read(e.dataTransfer.files); }}>
          <button className="primary" onClick={() => input.current?.click()}>{t.chooseFile}</button> <span className="muted">{t.dropHere}</span>
          <input ref={input} type="file" multiple hidden data-testid="file" onChange={(e) => { void importer.read(e.target.files); e.target.value = ''; }} />
        </div>
        <p className="muted">{t.openHint}</p>
        {importer.error && <p className="notice bad" role="alert">{importer.error}</p>}
        {importer.result && (
          <div className="notice good">
            <b>{f(t.imported, { classes: importer.result.school.classes.length, teachers: importer.result.school.teachers.length, lessons: importer.result.school.lessons.length })}</b>
            {(['changed', 'skipped'] as const).map((level) => {
              const notes = importer.result!.notes.filter((n) => n.level === level);
              return notes.length > 0 && <div key={level}><p>{level === 'changed' ? t.changedNote : t.skippedNote}:</p><ul>{notes.map((n) => <li key={n.what}>{n.what}{n.count > 1 ? ` (${n.count}×)` : ''}</li>)}</ul></div>;
            })}
          </div>
        )}
        <div className="row">
          <button onClick={() => download('lessons.csv', '\uFEFF' + lessonTemplate(m), 'text/csv')}>{t.template}</button>
          <button onClick={() => replace(() => update(demoSchool(m)))}>{t.demo}</button>
          <button onClick={() => replace(onNew)}>{t.newSchool}</button>
        </div>
      </section>
      <section>
        <h2>{t.exportTitle}</h2>
        <div className="row">
          <button onClick={() => download(`${base}.json`, stringifySchool(school), 'application/json')}>{t.exportJson}</button>
          <button disabled={!school.plan.length} onClick={() => download(`${base}.html`, exportHtml(school, { messages: m, language }), 'text/html')}>{t.exportHtml}</button>
          <button disabled={!school.plan.length} onClick={() => download(`${base}.csv`, '\uFEFF' + planCsv(school, m), 'text/csv')}>{t.exportCsv}</button>
          <button disabled={!school.plan.length} onClick={() => download('GPU001.TXT', exportGpu001(school), 'text/plain')}>{t.exportGpu}</button>
        </div>
        <h3>{t.exportIcs}</h3>
        <div className="row">
          <select aria-label={t.exportIcs} value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="" />
            <optgroup label={t.teachers}>{school.teachers.map((x) => <option key={x.id} value={`t:${x.id}`}>{x.name}</option>)}</optgroup>
            <optgroup label={t.classes}>{school.classes.map((x) => <option key={x.id} value={`c:${x.id}`}>{x.name}</option>)}</optgroup>
          </select>
          <button disabled={!who || !calendarReady || !school.plan.length} onClick={() => { const id = who.slice(2); download(`${base}.ics`, exportIcs(school, who[0] === 't' ? { teacherId: id } : { classId: id }), 'text/calendar'); }}>.ics</button>
        </div>
        {!calendarReady && <p className="muted">{t.icsNeeds}</p>}
        <h3>{t.term}</h3>
        <div className="row">
          <label>{t.from}<input type="date" value={school.termStart ?? ''} onChange={(e) => setDate('termStart', e.target.value)} /></label>
          <label>{t.to}<input type="date" value={school.termEnd ?? ''} onChange={(e) => setDate('termEnd', e.target.value)} /></label>
          <label>{t.weekA}<input type="date" value={school.weekAStart ?? ''} onChange={(e) => setDate('weekAStart', e.target.value)} /></label>
        </div>
        <h3>{t.holidays}</h3>
        <ul className="rows">
          {(school.holidays ?? []).map((h, i) => (
            <li key={i}><div className="line">
              <b className="cell-subject">{h.name}</b>
              <span className="muted grow">{h.from === h.to ? d(h.from) : `${d(h.from)} – ${d(h.to)}`}</span>
              <button className="quiet" aria-label={`${t.remove} ${h.name}`} onClick={() => update((s) => ({ ...s, holidays: s.holidays?.filter((x) => x !== h) }))}>×</button>
            </div></li>
          ))}
        </ul>
        <HolidayForm />
      </section>
      <section>
        <h2>{t.phoneTitle}</h2>
        <p>{t.phoneText}</p>
        <label className="check"><input type="checkbox" checked={withTeachers} onChange={(e) => { setWithTeachers(e.target.checked); localStorage.setItem('bellwerk.phone.teachers', e.target.checked ? 'yes' : 'no'); }} />{t.phoneTeachers}</label>
        <div className="row">
          <button className="primary" disabled={!phoneReady} onClick={() => download(`${base}-phone.html`, phonePage(), 'text/html')}>{t.phoneSave}</button>
          <button disabled={!phoneReady} onClick={() => printPage(phonePage())}>{t.phoneLook}</button>
        </div>
        {!canPublish(school) && <p className="notice bad">{t.phoneNeeds}</p>}
        <p className="muted">{t.phonePrivacy}</p>
      </section>
      <p className="muted">{t.privacy}</p>
    </div>
  );
}

function HolidayForm() {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  return (
    <form className="row add-form" onSubmit={(e) => {
      e.preventDefault();
      update((s) => ({ ...s, holidays: [...(s.holidays ?? []), { name, from, to: to || from }].sort((a, b) => (a.from < b.from ? -1 : 1)) }));
      setName('');
      setFrom('');
      setTo('');
    }}>
      <label>{t.name}<input required value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label>{t.from}<input type="date" required max="9999-12-31" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
      <label>{t.to}<input type="date" min={from} max="9999-12-31" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      <button>{t.add}</button>
    </form>
  );
}
