import { checkPlan, demoSchool, diagnose, emptySchool, defaultRules, stringifySchool, type Messages, type School } from 'bellwerk';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CoverPage } from './CoverPage';
import { DutyPage } from './DutyPage';
import { StaffPage } from './StaffPage';
import { DataPage } from './DataPage';
import { FilesPage, useImporter } from './FilesPage';
import { I18nContext, languages, makeI18n } from './i18n';
import { usePlanner } from './planner';
import { RulesPage } from './RulesPage';
import { download, fileName, redo, undo, update, useStore } from './store';
import { TimetablePage } from './TimetablePage';

const PAGES = ['timetable', 'data', 'rules', 'duties', 'substitutions', 'staff', 'files'] as const;
type Page = (typeof PAGES)[number];

const newSchool = (m: Messages): School => ({ ...emptySchool(m.newSchool, m.weekdays), rules: defaultRules() });

export function App() {
  const { school, canUndo, canRedo, storageFailed, unreadable } = useStore();
  const [language, setLanguage] = useState(() => localStorage.getItem('bellwerk.language') ?? navigator.language.slice(0, 2));
  const i18n = useMemo(() => makeI18n(language), [language]);
  const { t, f, m } = i18n;
  const [page, setPage] = useState<Page>('timetable');
  const planner = usePlanner(school);
  const importer = useImporter(i18n, () => setPage('files'));
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.documentElement.lang = i18n.language;
    localStorage.setItem('bellwerk.language', i18n.language);
  }, [i18n]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      if ((e.target instanceof HTMLInputElement && !/^(checkbox|radio|range|color)$/.test(e.target.type)) || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      e.preventDefault();
      if (key === 'y' || e.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const check = useMemo(() => (school ? checkPlan(school) : undefined), [school]);
  const findings = useMemo(() => {
    try {
      return school ? diagnose(school) : [];
    } catch (e) {
      // This is only advice. The timetable works without it.
      console.error(e);
      return [];
    }
  }, [school]);

  const languagePicker = (
    <select aria-label={t.language} value={i18n.language} onChange={(e) => setLanguage(e.target.value)}>
      {Object.entries(languages).map(([key, l]) => (
        <option key={key} value={key}>{l.label}</option>
      ))}
    </select>
  );

  if (!school || !check)
    return (
      <I18nContext value={i18n}>
        <main className="welcome" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void importer.read(e.dataTransfer.files); }}>
          <div className="welcome-top"><Logo />{languagePicker}</div>
          {unreadable && <div className="notice bad" role="alert"><p>{t.unreadable}</p><button onClick={() => download('bellwerk.json', unreadable, 'application/json')}>{t.save}</button></div>}
          <h1>{t.welcome}</h1>
          <p className="lead">{t.welcomeText}</p>
          <div className="row">
            <button className="primary" onClick={() => update(demoSchool(m))}>{t.demo}</button>
            <button onClick={() => fileInput.current?.click()}>{t.openFile}</button>
            <button onClick={() => { update(newSchool(m)); setPage('data'); }}>{t.begin}</button>
            {canRedo && <button onClick={redo}>{t.redo}</button>}
          </div>
          <input ref={fileInput} type="file" multiple hidden onChange={(e) => { void importer.read(e.target.files); e.target.value = ''; }} />
          {importer.error && <p className="notice bad" role="alert">{importer.error}</p>}
          <p className="muted">{t.openHint}</p>
          <p className="muted">{t.privacy}</p>
        </main>
      </I18nContext>
    );

  const required = check.broken.filter((b) => b.required).length;
  const clashes = check.clashes.length + check.blocked.length + check.acrossBreak.length;
  const bad = check.unplaced.length + clashes + required;
  const status = [
    check.unplaced.length && f(t.nUnplaced, { n: check.unplaced.length }),
    clashes && f(t.nClashes, { n: clashes }),
    required && f(t.nRequired, { n: required }),
  ].filter(Boolean);

  const startPlanning = (keepPlan: boolean): void => {
    const now = new Date().toLocaleDateString('sv');
    const ahead = (school.covers ?? []).filter((c) => c.date >= now).length;
    if (ahead && !window.confirm(f(t.planAsk, { n: ahead }))) return;
    if (!keepPlan) setPage('timetable');
    planner.start(school, keepPlan);
  };

  return (
    <I18nContext value={i18n}>
      <header className="top">
        <Logo />
        <nav aria-label="Bellwerk">
          {PAGES.map((p) => (
            <button key={p} aria-current={page === p ? 'page' : undefined} onClick={() => setPage(p)}>{t[p]}</button>
          ))}
        </nav>
        <div className="top-end">
          <button className="icon" title={t.undo} aria-label={t.undo} disabled={!canUndo} onClick={undo}>↶</button>
          <button className="icon" title={t.redo} aria-label={t.redo} disabled={!canRedo} onClick={redo}>↷</button>
          <button onClick={() => download(`${fileName(school)}.json`, stringifySchool(school), 'application/json')}>{t.save}</button>
          {languagePicker}
        </div>
      </header>
      {storageFailed && <p className="notice bad" role="alert">{t.storageFull}</p>}
      <div className="status">
        <strong>{school.name}</strong>
        <span className={bad ? 'chip bad' : 'chip good'} data-testid="status">{school.lessons.length === 0 ? '–' : bad ? status.join(' · ') : t.planOk}</span>
        {check.score.wishes > 0 && check.unplaced.length === 0 && <span className="chip">{f(t.nWishes, { n: check.broken.filter((b) => !b.required).length })}</span>}
        <span className="grow" />
        {planner.progress ? (
          <>
            <span className="muted" aria-live="polite">{t.planning} · {f(t.nUnplaced, { n: planner.progress.unplaced })} · {f(t.nRequired, { n: Math.ceil(planner.progress.required) })}</span>
            <progress value={planner.progress.progress} max={1} aria-label={t.planning} />
            <button onClick={planner.stop}>{t.stop}</button>
          </>
        ) : (
          <>
            {school.plan.length > 0 && <button disabled={!school.lessons.length} onClick={() => startPlanning(true)}>{t.improve}</button>}
            <button className="primary" disabled={!school.lessons.length} onClick={() => startPlanning(false)}>{t.plan}</button>
          </>
        )}
      </div>
      <main className="page" inert={!!planner.progress}>
        {page === 'timetable' && <TimetablePage school={school} check={check} findings={findings} />}
        {page === 'data' && <DataPage school={school} />}
        {page === 'rules' && <RulesPage school={school} check={check} />}
        {page === 'substitutions' && <CoverPage school={school} />}
        {page === 'duties' && <DutyPage school={school} />}
        {page === 'staff' && <StaffPage school={school} />}
        {page === 'files' && <FilesPage school={school} importer={importer} onNew={() => { update(newSchool(m)); setPage('data'); }} />}
      </main>
    </I18nContext>
  );
}

function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <path d="M16 4c-5 0-7.500 3.600-7.500 8.500V18L6 22h20l-2.500-4v-5.500C23.500 7.600 21 4 16 4z" fill="var(--bell)" />
        <circle cx="16" cy="25.500" r="2.800" fill="var(--bell)" />
      </svg>
      Bellwerk
    </span>
  );
}
