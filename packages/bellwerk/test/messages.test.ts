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
});
