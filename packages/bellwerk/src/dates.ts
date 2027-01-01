import type { School, Week } from './model.js';

/** Dates are plain "YYYY-MM-DD" strings. All arithmetic is in UTC, so clock changes can't shift a day. */
const DAY_MS = 86_400_000;
export const toUtc = (date: string): number => {
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(ms) || fromUtc(ms) !== date) throw new Error(`"${date}" is not a date like 2027-01-31`);
  return ms;
};
export const fromUtc = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const addDays = (date: string, n: number): string => fromUtc(toUtc(date) + n * DAY_MS);
/** For people to read, such as 19.04.2027 in German. */
export function showDate(date: string, language = 'en'): string {
  try {
    const locale = language.slice(0, 2).toLowerCase();
    return new Date(toUtc(date)).toLocaleDateString(locale === 'en' ? 'en-GB' : locale, { dateStyle: 'medium', timeZone: 'UTC' });
  } catch {
    return date; // not a real date or language
  }
}
/** 1 = Monday to 7 = Sunday. */
export const weekdayOf = (date: string): number => new Date(toUtc(date)).getUTCDay() || 7;
export const mondayOf = (date: string): string => addDays(date, 1 - weekdayOf(date));

/** Index of the day in the week plan, or -1 when there is no school: a free weekday or a holiday. */
export function dayIndexOf(school: School, date: string): number {
  if (school.holidays?.some((h) => h.from <= date && date <= h.to)) return -1;
  const weekday = weekdayOf(date);
  return school.days.findIndex((d) => d.weekday === weekday);
}

/** A or B, or undefined when the school has not set an A week. */
export function weekOf(school: School, date: string): Week | undefined {
  if (!school.weekAStart) return undefined;
  const weeks = Math.round((toUtc(mondayOf(date)) - toUtc(mondayOf(school.weekAStart))) / (7 * DAY_MS));
  return ((weeks % 2) + 2) % 2 === 0 ? 'A' : 'B';
}
