import { describe, expect, it } from 'vitest';
import { importFet, messagesFor, parseSchool, schoolProblems } from '../src/index.js';

describe('errors of a broken file', () => {
  it('come in the language of the reader', () => {
    const de = messagesFor('de');
    expect(() => parseSchool('{')).toThrow('This is not a valid Bellwerk file:\n- the file is not JSON');
    expect(() => parseSchool('{', de)).toThrow('Das ist keine gültige Bellwerk-Datei:\n- die Datei ist kein JSON');
    expect(schoolProblems({ format: 'bellwerk', version: 2 })).toEqual(['file version 2 is not supported, this program reads version 1']);
    expect(schoolProblems({ format: 'bellwerk', version: 1 }, de)).toContain('«days» ist keine Liste');
    expect(() => importFet('<fet><a></b></fet>')).toThrow('Broken XML: </b> does not close <a>');
    expect(() => importFet('<fet><a></b></fet>', messagesFor('fr'))).toThrow('XML défectueux : </b> ne ferme pas <a>');
    expect(() => importFet('<fet>', messagesFor('it'))).toThrow('XML difettoso: <fet> non viene mai chiuso');
  });
  it('name a broken rule, absence and duty post in the language of the reader', () => {
    const broken = {
      format: 'bellwerk', version: 1, name: 'x', days: [{ id: 'mo', name: 'Mo' }], periods: [{ id: 'p1', name: '1' }],
      subjects: [], teachers: [], classes: [], rooms: [], lessons: [], plan: [],
      rules: [{ id: 'r1', type: 'x', on: { blocksOf: 3 } }], absences: [{ id: 'a1', kind: 'pupil', from: '2027-01-04', to: '2027-01-05' }],
      substitutions: [{ date: 'soon', lessonId: 'l9' }], dutyPosts: [{ id: 'yard', name: 'Yard', after: 7 }],
    };
    const english = schoolProblems(broken);
    const german = schoolProblems(broken, messagesFor('de'));
    for (const line of ['rule "r1" has a broken "blocksOf"', 'absence "a1" is of an unknown kind', 'the duty post "yard" is outside the day']) expect(english).toContain(line);
    for (const line of ['die Regel «r1» hat ein fehlerhaftes «blocksOf»', 'die Abwesenheit «a1» hat eine unbekannte Art', 'der Aufsichtsort «yard» liegt ausserhalb des Tages']) expect(german).toContain(line);
    expect(german).toHaveLength(english.length);
    for (const lang of ['de', 'fr', 'it'] as const) expect(schoolProblems(broken, messagesFor(lang)).join('\n')).not.toMatch(/[{}ß]/);
  });
});
