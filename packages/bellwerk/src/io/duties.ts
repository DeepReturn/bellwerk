import { dutyDays } from '../duties.js';
import { en, type Messages } from '../locales/en.js';
import { fillIn } from '../locales/index.js';
import type { School } from '../model.js';
import { escapeHtml, page, type HtmlOptions } from './html.js';

/** "09:20–09:40", or "after period 2" when the school has no clock times. */
export function breakName(school: School, after: number, m: Messages = en): string {
  const next = school.periods[after + 1];
  const last = school.periods[after];
  if (last?.end && next?.start) return `${last.end}–${next.start}`;
  return last ? fillIn(m.words.afterPeriod, { period: last.name }) : m.words.beforeSchool;
}

/** The weekly plan of break duties as a page to print. */
export function exportDutiesHtml(school: School, options: HtmlOptions = {}): string {
  const m = options.messages ?? en;
  const name = (id: string): string => school.teachers.find((t) => t.id === id)?.name ?? '';
  const posts = [...(school.dutyPosts ?? [])].sort((a, b) => a.after - b.after);
  const rows = posts.map((post) => {
    const days = new Set(dutyDays(school, post));
    const cells = school.days.map((_, day) => {
      if (!days.has(day)) return '<td></td>';
      const who = (school.duties ?? []).filter((d) => d.postId === post.id && d.day === day).map((d) => escapeHtml(name(d.teacherId)));
      while (who.length < (post.people ?? 1)) who.push(`<i>${escapeHtml(m.words.open)}</i>`);
      return `<td>${who.join('<br>')}</td>`;
    });
    return `<tr><th>${escapeHtml(breakName(school, post.after, m))}<small>${escapeHtml(post.name)}</small></th>${cells.join('')}</tr>`;
  });
  const title = `${m.words.duties} ${school.name}`;
  const head = school.days.map((d) => `<th>${escapeHtml(d.name)}</th>`).join('');
  const style = '<style>th:first-child,tbody th{width:140px}</style>';
  return page(title, `${style}<h1>${escapeHtml(title)}</h1><table><thead><tr><th></th>${head}</tr></thead><tbody>${rows.join('')}</tbody></table><footer>${escapeHtml(m.words.made)}</footer>`, options.language ?? 'en');
}
