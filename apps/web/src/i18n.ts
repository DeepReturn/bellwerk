import { fillIn, messagesFor, type Messages } from 'bellwerk';
import { createContext, useContext } from 'react';

const en = {
  timetable: 'Timetable', data: 'School', rules: 'Rules', substitutions: 'Substitutions', files: 'Files',
  classes: 'Classes', teachers: 'Teachers', rooms: 'Rooms', subjects: 'Subjects', lessons: 'Lessons', times: 'Days and periods',
  plan: 'Plan timetable', improve: 'Improve plan', stop: 'Stop and keep the best', planning: 'Planning', undo: 'Undo', redo: 'Redo', save: 'Save file',
  allPlaced: 'All lessons placed', nUnplaced: '{n} not placed', nClashes: '{n} clashes', nRequired: '{n} required rules broken', nWishes: '{n} wishes open', planOk: 'No clashes, all required rules kept',
  notPlaced: 'Not placed yet', pickLesson: 'Pick a lesson to see where it can go.', moveHint: 'Pick a time for it. Green works, yellow breaks a rule, red is taken.',
  lock: 'Lock', unlock: 'Unlock', takeOut: 'Take out', room: 'Room', teacher: 'Teacher', class: 'Class', subject: 'Subject', week: 'Week', everyWeek: 'Every week', bothWeeks: 'Both weeks', close: 'Close', edit: 'Edit',
  takenBy: 'Taken by {names}', blockedTime: 'Someone is blocked then', noRoom: 'No suitable room is free', breaksRule: 'Breaks a required rule', worse: 'Fewer wishes come true', better: 'Better than now', same: 'Works',
  problems: 'Open points', noProblems: 'Nothing to fix here.', cantWork: 'This can’t work yet', cantWorkHint: 'No plan can solve these points. Change the data first.',
  add: 'Add', remove: 'Remove', name: 'Name', short: 'Short', size: 'Students', capacity: 'Seats', homeRoom: 'Home room', color: 'Color', groups: 'Groups', availability: 'Available times',
  availabilityHint: 'Click or drag over times that are never possible.', free: 'free', blocked: 'blocked', teaches: 'Can teach', division: 'Division', groupHint: 'Groups in the same division can have lessons at the same time.',
  blocks: 'Periods per week', blocksHint: '4 means four single periods. 2+1+1 means one double and two singles.', whole: 'Whole class', none: 'None', anyRoom: 'Any one of these rooms', search: 'Search', students: 'Classes and groups',
  start: 'Start', end: 'End', breakAfter: 'Long break after it', addDay: 'Add day', addPeriod: 'Add period', periodsTotal: '{n} periods a week',
  removeAsk: 'Remove “{name}”? It is used in {n} lessons, which change too.', required: 'Required', wish: 'Wish', weight: 'Weight', addRule: 'Add rule', forWhom: 'Applies to', everyone: 'All', chosen: 'Chosen', ruleBroken: 'broken {n}×', kept: 'kept',
  date: 'Date', absent: 'Absent', addAbsence: 'Add absence', from: 'From', to: 'To', reason: 'Reason', wholeDay: 'Whole day', firstPeriod: 'From period', lastPeriod: 'To period', absences: 'Absences', toCover: 'Lessons affected',
  propose: 'Fill in proposals', cancelLesson: 'Cancel lesson', selfStudy: 'Self-study', candidates: 'Who can step in', noCandidates: 'Nobody is free. Cancel the lesson or let the class work alone.', print: 'Print list', solved: 'Settled', open: 'Open', noSchool: 'No school on this day.', nothing: 'Nobody is absent. Everything runs as planned.', change: 'Change', nCovers: '{n} in 4 weeks',
  openFile: 'Open or import a file', openHint: 'Bellwerk files, FET files (.fet), Untis text files (GPU001.TXT, GPU002.TXT and more, all at once) and lesson tables (.csv).', chooseFile: 'Choose files', dropHere: 'or drop them here',
  exportTitle: 'Save and share', exportJson: 'Bellwerk file', exportHtml: 'All timetables as a page to print', exportCsv: 'Table for Excel', exportGpu: 'Untis format GPU001', exportIcs: 'Calendar for one person or class', template: 'Empty lesson table', term: 'Term', weekA: 'A day in an A week', newSchool: 'New, empty school', demo: 'Open the example school', schoolName: 'Name of the school',
  replaceAsk: 'Open this instead of “{name}”? You can undo it.', imported: '{classes} classes, {teachers} teachers and {lessons} lessons read.', changedNote: 'Read in a different form', skippedNote: 'Left out', privacy: 'Everything stays on this computer. Bellwerk has no server and sends nothing anywhere.',
  storageFull: 'This browser can’t keep the school for next time. Save it as a file.', welcome: 'School timetables, planned on your own computer', welcomeText: 'Enter lessons, teachers and rooms. Bellwerk finds a plan without clashes, shows what stands in the way when there is none, and finds substitutes when someone is ill.', begin: 'Start empty', sourceCode: 'Free and open source',
  icsNeeds: 'Calendars need term dates and a start and end time for every period.', noLessons: 'Add classes, teachers and lessons first, or open a file.', details: 'Details', done: 'Done', selectOne: 'Pick one on the left.',
};
export type Text = typeof en;

const de: Text = {
  timetable: 'Stundenplan', data: 'Schule', rules: 'Regeln', substitutions: 'Vertretungen', files: 'Dateien',
  classes: 'Klassen', teachers: 'Lehrpersonen', rooms: 'Zimmer', subjects: 'Fächer', lessons: 'Unterricht', times: 'Tage und Zeiten',
  plan: 'Stundenplan berechnen', improve: 'Plan verbessern', stop: 'Stoppen und besten Plan behalten', planning: 'Berechnung läuft', undo: 'Rückgängig', redo: 'Wiederholen', save: 'Datei speichern',
  allPlaced: 'Alles eingeplant', nUnplaced: '{n} nicht eingeplant', nClashes: '{n} Konflikte', nRequired: '{n} Pflichtregeln verletzt', nWishes: '{n} Wünsche offen', planOk: 'Keine Konflikte, alle Pflichtregeln eingehalten',
  notPlaced: 'Noch nicht eingeplant', pickLesson: 'Lektion anklicken, um zu sehen, wohin sie passt.', moveHint: 'Zeit auswählen. Grün passt, Gelb verletzt eine Regel, Rot ist belegt.',
  lock: 'Fixieren', unlock: 'Lösen', takeOut: 'Herausnehmen', room: 'Zimmer', teacher: 'Lehrperson', class: 'Klasse', subject: 'Fach', week: 'Woche', everyWeek: 'Jede Woche', bothWeeks: 'Beide Wochen', close: 'Schliessen', edit: 'Bearbeiten',
  takenBy: 'Belegt durch {names}', blockedTime: 'Jemand ist dann gesperrt', noRoom: 'Kein passendes Zimmer frei', breaksRule: 'Verletzt eine Pflichtregel', worse: 'Weniger Wünsche erfüllt', better: 'Besser als jetzt', same: 'Passt',
  problems: 'Offene Punkte', noProblems: 'Hier gibt es nichts zu tun.', cantWork: 'So kann es nicht aufgehen', cantWorkHint: 'Kein Plan kann diese Punkte lösen. Zuerst die Angaben ändern.',
  add: 'Hinzufügen', remove: 'Entfernen', name: 'Name', short: 'Kürzel', size: 'Lernende', capacity: 'Plätze', homeRoom: 'Klassenzimmer', color: 'Farbe', groups: 'Gruppen', availability: 'Verfügbare Zeiten',
  availabilityHint: 'Zeiten anklicken oder überstreichen, die nie möglich sind.', free: 'frei', blocked: 'gesperrt', teaches: 'Kann unterrichten', division: 'Einteilung', groupHint: 'Gruppen derselben Einteilung können gleichzeitig Unterricht haben.',
  blocks: 'Lektionen pro Woche', blocksHint: '4 heisst vier Einzellektionen. 2+1+1 heisst eine Doppellektion und zwei einzelne.', whole: 'Ganze Klasse', none: 'Keines', anyRoom: 'Eines dieser Zimmer', search: 'Suchen', students: 'Klassen und Gruppen',
  start: 'Beginn', end: 'Ende', breakAfter: 'Danach grosse Pause', addDay: 'Tag hinzufügen', addPeriod: 'Lektion hinzufügen', periodsTotal: '{n} Lektionen pro Woche',
  removeAsk: '«{name}» entfernen? Betroffen sind {n} Unterrichtseinträge, sie werden angepasst.', required: 'Pflicht', wish: 'Wunsch', weight: 'Gewicht', addRule: 'Regel hinzufügen', forWhom: 'Gilt für', everyone: 'Alle', chosen: 'Ausgewählte', ruleBroken: '{n}× verletzt', kept: 'eingehalten',
  date: 'Datum', absent: 'Abwesend', addAbsence: 'Abwesenheit eintragen', from: 'Von', to: 'Bis', reason: 'Grund', wholeDay: 'Ganzer Tag', firstPeriod: 'Ab Lektion', lastPeriod: 'Bis Lektion', absences: 'Abwesenheiten', toCover: 'Betroffene Lektionen',
  propose: 'Vorschläge übernehmen', cancelLesson: 'Lektion streichen', selfStudy: 'Selbststudium', candidates: 'Wer kann einspringen', noCandidates: 'Niemand ist frei. Lektion streichen oder die Klasse selbständig arbeiten lassen.', print: 'Liste drucken', solved: 'Geregelt', open: 'Offen', noSchool: 'An diesem Tag ist keine Schule.', nothing: 'Niemand fehlt. Alles läuft nach Plan.', change: 'Ändern', nCovers: '{n} in 4 Wochen',
  openFile: 'Datei öffnen oder importieren', openHint: 'Bellwerk-Dateien, FET-Dateien (.fet), Untis-Textdateien (GPU001.TXT, GPU002.TXT und weitere, alle zusammen) und Unterrichtstabellen (.csv).', chooseFile: 'Dateien wählen', dropHere: 'oder hier ablegen',
  exportTitle: 'Speichern und weitergeben', exportJson: 'Bellwerk-Datei', exportHtml: 'Alle Stundenpläne als Seite zum Drucken', exportCsv: 'Tabelle für Excel', exportGpu: 'Untis-Format GPU001', exportIcs: 'Kalender für eine Person oder Klasse', template: 'Leere Unterrichtstabelle', term: 'Semester', weekA: 'Ein Tag in einer A-Woche', newSchool: 'Neue, leere Schule', demo: 'Beispielschule öffnen', schoolName: 'Name der Schule',
  replaceAsk: 'Statt «{name}» öffnen? Das lässt sich rückgängig machen.', imported: '{classes} Klassen, {teachers} Lehrpersonen und {lessons} Unterrichtseinträge gelesen.', changedNote: 'In anderer Form übernommen', skippedNote: 'Weggelassen', privacy: 'Alles bleibt auf diesem Computer. Bellwerk hat keinen Server und sendet nichts.',
  storageFull: 'Dieser Browser kann die Schule nicht bis zum nächsten Mal behalten. Bitte als Datei speichern.', welcome: 'Stundenpläne, berechnet auf dem eigenen Computer', welcomeText: 'Unterricht, Lehrpersonen und Zimmer eintragen. Bellwerk findet einen Plan ohne Konflikte, zeigt sonst, woran es liegt, und findet Vertretungen, wenn jemand krank ist.', begin: 'Leer beginnen', sourceCode: 'Frei und quelloffen',
  icsNeeds: 'Für Kalender braucht es Semesterdaten sowie Beginn und Ende jeder Lektion.', noLessons: 'Zuerst Klassen, Lehrpersonen und Unterricht eintragen oder eine Datei öffnen.', details: 'Details', done: 'Fertig', selectOne: 'Links auswählen.',
};

export const languages: Record<string, { label: string; text: Text }> = { en: { label: 'English', text: en }, de: { label: 'Deutsch', text: de } };
export interface I18n {
  language: string;
  t: Text;
  m: Messages;
  f: (text: string, values: Record<string, unknown>) => string;
}
export const makeI18n = (language: string): I18n => {
  const key = languages[language] ? language : 'en';
  return { language: key, t: languages[key]!.text, m: messagesFor(key), f: fillIn };
};
export const I18nContext = createContext<I18n>(makeI18n('en'));
export const useI18n = (): I18n => useContext(I18nContext);
