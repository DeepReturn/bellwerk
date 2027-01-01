/** Look and behaviour of the page made by `exportPhoneHtml`. It has to run on its own, so it is kept as text. */
export const PHONE_STYLE = `
:root{color-scheme:light dark;--bg:#eef2f3;--panel:#fff;--ink:#14242a;--soft:#586a72;--line:#d3dcdf;--main:#0f6b78;--main-ink:#fff;--bell:#f2b632;--good:#1d7a45;--good-bg:#dff2e5;--warn:#7d5100;--warn-bg:#fdeec4;--bad:#ab2c24;--bad-bg:#fbe1de}
@media(prefers-color-scheme:dark){:root{--bg:#0e191d;--panel:#16252a;--ink:#e4edef;--soft:#9bafb6;--line:#2b3f46;--main:#3aa6b4;--main-ink:#06181b;--good:#7fd6a0;--good-bg:#16382a;--warn:#f3c969;--warn-bg:#41340f;--bad:#ff9d94;--bad-bg:#46211e}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.4 "Avenir Next","Segoe UI",system-ui,sans-serif;overflow-wrap:anywhere}
button,input{font:inherit;color:inherit}button{cursor:pointer;background:var(--panel);border:1px solid var(--line);border-radius:9px;min-height:44px;padding:6px 12px}
:focus-visible{outline:3px solid var(--bell);outline-offset:1px}h1,h2,p,ul{margin:0}ul{padding:0;list-style:none}
header{background:#123c46;color:#eaf3f4;padding:max(12px,env(safe-area-inset-top)) 16px 12px}header>*{max-width:640px;margin:0 auto}
header p{font-size:14px;opacity:.85}header div{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}h1{font-size:25px;line-height:1.2;flex:1 1 7em;min-width:0}
header button{background:rgb(255 255 255/.12);border-color:transparent;flex:none;overflow-wrap:normal}
main{max-width:640px;margin:0 auto;padding:12px 12px 32px;display:grid;gap:12px}
h2{font-size:17px}.soft{color:var(--soft);font-size:14px}
.bar{display:flex;gap:8px;align-items:center}.bar>b{flex:1;text-align:center}.bar>button{min-width:48px;font-size:20px;line-height:1}
.tabs{display:flex;background:var(--line);border-radius:11px;padding:3px}.tabs button{flex:1;border:0;background:none;min-height:40px}.tabs button[aria-pressed=true]{background:var(--panel);font-weight:600}
.days{display:flex;gap:6px}.days button{flex:1;padding:5px 0;min-width:0;line-height:1.25;position:relative}.days small{display:block;color:var(--soft)}
.days button[aria-pressed=true]{background:var(--main);color:var(--main-ink);border-color:var(--main)}.days [aria-pressed=true] small{color:inherit}
.days .dot:after,.col .dot:after{content:"";position:absolute;top:3px;right:3px;width:9px;height:9px;border-radius:9px;background:var(--bell);border:1px solid var(--panel)}.days .dot:after{top:-4px;right:-3px;width:12px;height:12px}
.list{display:grid;gap:8px}.item{display:grid;grid-template-columns:56px minmax(0,1fr);gap:8px}.time{text-align:right;padding-top:9px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.25}.time small{display:block;font-weight:400;color:var(--soft)}
.card{background:var(--panel);border-radius:10px;border-left:6px solid var(--c,#8b98a8);padding:9px 12px;min-width:0}.card b{font-size:17px}.card p{color:var(--soft)}
.card .now{color:var(--ink);font-weight:600}.off b{text-decoration:line-through}.off b,.off p{opacity:.7}
.chip{display:inline-block;border-radius:99px;padding:1px 10px;font-size:14px;font-weight:600;background:var(--warn-bg);color:var(--warn);margin:3px 5px 3px 0}.chip.bad{background:var(--bad-bg);color:var(--bad)}
.empty{text-align:center;color:var(--soft);padding:38px 12px}
.names{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}.names.long{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}.names button{font-weight:600}.names.long button{text-align:left}
input{width:100%;border:1px solid var(--line);border-radius:9px;background:var(--panel);padding:10px 12px}
details{background:var(--panel);border-radius:10px;padding:0 12px}summary{padding:11px 0;cursor:pointer}details p{padding-bottom:8px}.groups{display:flex;flex-wrap:wrap;gap:7px;padding-bottom:12px}
.groups button{border-radius:99px}.groups button[aria-pressed=true]{background:var(--good-bg);color:var(--good);border-color:var(--good)}.groups button[aria-pressed=false]{text-decoration:line-through;color:var(--soft)}
.grid{display:grid;background:var(--panel);border:1px solid var(--line);border-radius:10px;overflow:hidden}.col{position:relative;border-left:1px solid var(--line);min-width:0}
.col>button{display:block;width:100%;height:46px;border:0;border-radius:0;padding:2px 0;font-size:14px;line-height:1.2;position:relative;background:none}.col>button[aria-current]{background:var(--main);color:var(--main-ink)}
.rows{position:relative;background:repeating-linear-gradient(var(--line) 0 1px,transparent 1px 58px)}.hour{height:58px;padding:5px 2px;text-align:center;font-size:13px;font-weight:600;line-height:1.25;border-top:1px solid var(--line)}.hour small{display:block;font-weight:400;font-size:11px;color:var(--soft)}
.cell{position:absolute;overflow:hidden;border:1px solid var(--panel);border-left:3px solid var(--c,#8b98a8);border-radius:5px;background:var(--bg);background:color-mix(in srgb,var(--c,#8b98a8) 17%,var(--panel));padding:2px 3px;font-size:12px;line-height:1.25;overflow-wrap:normal;text-align:left;min-height:0}
.cell b,.cell span{display:block;overflow:hidden;text-overflow:clip;white-space:nowrap}.cell b{white-space:normal;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}.cell.side b{display:block;white-space:nowrap}.cell.off b,.cell.off span{opacity:.6;text-decoration:line-through}.cell.new{outline:2px solid var(--bell);outline-offset:-2px}
footer{text-align:center;color:var(--soft);font-size:14px}`;

/**
 * Plain JavaScript for phones that are some years old. Names reach the page only as text, never as HTML.
 * No backslashes, backticks or dollar signs in here.
 */
export const PHONE_SCRIPT = `
(function () {
  'use strict';
  var page = JSON.parse(document.getElementById('data').textContent);
  var d = page.data, t = page.texts, lang = page.language === 'en' ? 'en-GB' : page.language;
  var app = document.getElementById('app');
  var DAY = 86400000, KEY = 'bellwerk.phone.' + d.school;
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* private mode */ }
  // Saved data can be damaged or from another version; anything but an object would throw on the first write.
  if (typeof saved !== 'object' || Array.isArray(saved)) saved = {};
  if (typeof saved.hidden !== 'object') delete saved.hidden;
  var me = null, view = saved.view === 'week' ? 'week' : 'day', date = '';

  function keep() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* private mode */ } }
  function fill(text, values) { return Object.keys(values).reduce(function (s, k) { return s.split('{' + k + '}').join(values[k]); }, text); }
  function el(tag, props, children) {
    var n = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === 'text') n.textContent = props[k];
      else if (k === 'on') n.addEventListener('click', props[k]);
      else if (k === 'color') return;
      else if (props[k] !== undefined && props[k] !== null) n.setAttribute(k, props[k]);
    });
    if (props && props.color) n.style.setProperty('--c', props.color);
    (children || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }

  // Dates are "YYYY-MM-DD" in UTC arithmetic, so clock changes can't shift a day.
  function ms(s) { return Date.parse(s + 'T00:00:00Z'); }
  function add(s, n) { return new Date(ms(s) + n * DAY).toISOString().slice(0, 10); }
  function weekday(s) { return new Date(ms(s)).getUTCDay() || 7; }
  function monday(s) { return add(s, 1 - weekday(s)); }
  function today() { var n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())).toISOString().slice(0, 10); }
  function show(s, how) { how.timeZone = 'UTC'; return new Date(ms(s)).toLocaleDateString(lang, how); }
  function week(s) {
    if (!d.weekA) return '';
    return Math.round((ms(monday(s)) - ms(d.weekA)) / (7 * DAY)) % 2 === 0 ? 'A' : 'B';
  }
  function time(p, edge) { var x = d.periods[p]; return (x && x[edge]) || ''; }

  function holiday(s) { return d.holidays.filter(function (h) { return h.from <= s && s <= h.to; })[0]; }
  function hidden() { var off = me && me.kind === 'class' && saved.hidden && saved.hidden[me.name]; return Array.isArray(off) ? off : []; }
  function classOf(l) { return l.audience.filter(function (a) { return a[0] === me.index && (a[1] === undefined || hidden().indexOf(d.classes[me.index].groups[a[1]]) < 0); }); }
  function audience(l) { return l.audience.map(function (a) { var c = d.classes[a[0]]; return a[1] === undefined ? c.name : c.name + ' / ' + c.groups[a[1]]; }).join(', '); }
  function names(list) { return list.map(function (i) { return d.teachers[i]; }).join(', '); }

  /** Everything on one date for the chosen class or teacher, changes included. */
  function items(s) {
    var day = d.weekdays.indexOf(weekday(s));
    if (day < 0 || (d.termStart && s < d.termStart) || (d.termEnd && s > d.termEnd) || holiday(s)) return [];
    var w = week(s), out = [];
    d.lessons.forEach(function (l, i) {
      if (l.day !== day || (l.week && w && l.week !== w)) return;
      var c = (d.changes[s] || []).filter(function (x) { return x.lesson === i; })[0];
      var kinds = c ? c.kinds.slice() : [], off = kinds.indexOf('cancel') >= 0, who, chips, extra = [];
      if (me.kind === 'class') {
        var own = classOf(l);
        if (!own.length) return;
        if (c && c.away && c.away.indexOf(me.index) >= 0) { kinds = ['classAway']; off = true; }
        else kinds = kinds.filter(function (k) { return k !== 'classAway'; });
        var groups = own.filter(function (a) { return a[1] !== undefined; }).map(function (a) { return d.classes[me.index].groups[a[1]]; }).filter(function (g) { return g !== l.subject; });
        var others = l.audience.map(function (a) { return a[0]; }).filter(function (x, n, all) { return x !== me.index && all.indexOf(x) === n; }).map(function (x) { return d.classes[x].name; });
        who = groups.concat(others.length ? ['+ ' + others.join(', ')] : []).join(' ');
        chips = kinds.map(function (k) { return [t[k], k]; });
        if (kinds.indexOf('selfStudy') < 0 || (c && c.teachers.length)) extra.push([names(c && !off ? c.teachers : l.teachers), kinds.indexOf('substitute') >= 0]);
      } else {
        var mine = l.teachers.indexOf(me.index) >= 0, there = c ? c.teachers.indexOf(me.index) >= 0 : mine;
        if (!mine && !there) return;
        who = audience(l);
        var allAway = c && c.away && l.audience.every(function (a) { return c.away.indexOf(a[0]) >= 0; });
        if (allAway) { kinds = ['classAway']; off = true; }
        else kinds = kinds.filter(function (k) { return k !== 'classAway' && (k !== 'substitute' || !mine || !there); });
        chips = kinds.map(function (k) { return [t[k], k]; });
        if (mine && !there && !off) { off = true; extra.push([names(c.teachers), true]); }
        else if (!mine && off) return;
      }
      var room = d.rooms[c && !off ? c.room : l.room];
      extra.push([room ? room.name : '', kinds.indexOf('room') >= 0]);
      out.push({ at: l.period, period: l.period, length: l.length, title: l.subject, short: l.short, color: l.color, who: who, chips: chips, off: off, extra: extra, room: room ? room.short : '', note: c && c.note, week: l.week && !w ? l.week : '' });
    });
    if (me.kind === 'teacher' && anyLesson(s, day, w)) d.duties.forEach(function (x, i) {
      if (x.day !== day) return;
      var c = (d.dutyChanges[s] || []).filter(function (y) { return y.duty === i; })[0];
      var mine = x.teacher === me.index, helps = c && c.teacher === me.index;
      if (!mine && !helps) return;
      out.push({ at: x.after + 0.5, duty: x.time, title: t.duties, who: x.place, chips: c ? [[c.teacher === undefined ? t.open : t.substitute, c.teacher === undefined ? 'open' : 'substitute']] : [], off: !!c && mine, extra: c && mine && c.teacher !== undefined ? [[d.teachers[c.teacher], true]] : [] });
    });
    return out.sort(function (a, b) { return a.at - b.at; });
  }
  function anyLesson(s, day, w) { return d.lessons.some(function (l) { return l.day === day && !(l.week && w && l.week !== w); }); }
  function changed(list) { return list.some(function (x) { return x.chips.length || x.note; }); }

  /** Today, or the next day with lessons once today's are over. */
  function startDate() {
    var s = today(), n = new Date(), clock = ('0' + n.getHours()).slice(-2) + ':' + ('0' + n.getMinutes()).slice(-2);
    var over = items(s).every(function (x) { var end = x.duty ? time(Math.floor(x.at) + 1, 'start') || time(Math.floor(x.at), 'end') : time(x.period + x.length - 1, 'end'); return end ? ('0' + end).slice(-5) <= clock : !!x.duty; });
    var first = over ? add(s, 1) : s;
    if (d.termStart && first < d.termStart) first = d.termStart;
    for (var i = 0; i < 70; i++) if (items(add(first, i)).length) return add(first, i);
    return s;
  }

  function choose(kind, index) {
    me = { kind: kind, index: index, name: kind === 'class' ? d.classes[index].name : d.teachers[index] };
    saved.me = { kind: kind, name: me.name };
    keep();
    // The address can be bookmarked or passed on.
    try { history.replaceState(null, '', '#' + kind + '=' + encodeURIComponent(me.name)); } catch (e) { /* opened from a file */ }
    date = startDate();
    draw();
    window.scrollTo(0, 0);
  }
  function find(kind, name) {
    if (kind === 'class') return d.classes.map(function (c) { return c.name; }).indexOf(name);
    return kind === 'teacher' && d.teacherPages ? d.teachers.indexOf(name) : -1;
  }
  function fromAddress() {
    var at = location.hash.indexOf('='), name = '';
    try { name = decodeURIComponent(location.hash.slice(at + 1)); } catch (e) { return false; }
    var kind = location.hash.slice(1, Math.max(1, at)), i = at < 0 ? -1 : find(kind, name);
    if (i < 0) return false;
    choose(kind, i);
    return true;
  }

  function drawChooser() {
    var box = el('div', { 'class': 'list' });
    function lists(query) {
      var q = query.trim().toLowerCase(), any = false;
      box.textContent = '';
      [['class', t.classes, d.classes.map(function (c) { return c.name; })], ['teacher', t.teachers, d.teacherPages ? d.teachers : []]].forEach(function (x) {
        var found = x[2].map(function (name, i) { return [name, i]; }).filter(function (y) { return y[0].toLowerCase().indexOf(q) >= 0; });
        if (x[0] === 'teacher') found.sort(function (a, b) { return a[0].localeCompare(b[0], lang); });
        if (!found.length) return;
        any = true;
        box.appendChild(el('h2', { text: x[1] }));
        box.appendChild(el('div', { 'class': found.some(function (y) { return y[0].length > 8; }) ? 'names long' : 'names' }, found.map(function (y) { return el('button', { text: y[0], on: function () { choose(x[0], y[1]); } }); })));
      });
      if (!any) box.appendChild(el('p', { 'class': 'empty', text: t.notFound }));
    }
    lists('');
    var input = el('input', { type: 'search', placeholder: t.search, 'aria-label': t.search });
    input.addEventListener('input', function () { lists(input.value); });
    app.textContent = '';
    app.appendChild(el('header', {}, [el('p', { text: d.school }), el('h1', { text: t.whose })]));
    app.appendChild(el('main', {}, [input, box, footer()]));
  }
  function footer() {
    var made = new Date(d.made).toLocaleString(lang, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return el('footer', {}, [el('p', { text: fill(t.asOf, { when: made }) }), el('p', { text: t.made })]);
  }

  function chip(x) { return el('span', { 'class': x[1] === 'cancel' || x[1] === 'open' ? 'chip bad' : 'chip', text: x[0] }); }
  function drawItem(x) {
    var last = x.period + x.length - 1, name = x.duty ? '' : d.periods[x.period].name + (x.length > 1 ? '–' + d.periods[last].name : '');
    var start = x.duty ? x.duty.split('–')[0] : time(x.period, 'start'), end = x.duty ? x.duty.split('–')[1] : time(last, 'end');
    return el('li', { 'class': 'item' }, [
      el('div', { 'class': 'time' }, [el('span', { text: start || name }), end && el('small', { text: end }), start && name && el('small', { text: '(' + name + ')' })]),
      el('div', { 'class': x.off ? 'card off' : 'card', color: x.color }, [
        el('b', { text: x.title + (x.week ? ' (' + t.week + ' ' + x.week + ')' : '') }),
        x.chips.length ? el('div', {}, x.chips.map(chip)) : null,
        x.who ? el('p', { text: x.who }) : null
      ].concat(x.extra.filter(function (y) { return y[0]; }).map(function (y) { return el('p', { 'class': y[1] ? 'now' : undefined, text: y[0] }); }), [x.note ? el('p', { 'class': 'now', text: x.note }) : null]))
    ]);
  }

  function daysOf(s) {
    var m = monday(s);
    return d.weekdays.filter(function (w) { return w; }).sort().map(function (w) { return add(m, w - 1); });
  }
  function go(s) { date = s; draw(); }
  function move(by) { var at = daysOf(date).indexOf(date), next = daysOf(add(monday(date), 7 * by)); go(next[Math.max(0, at)] || date); }

  function drawGrid(days) {
    var H = 58, rows = d.periods.length;
    var byDay = days.map(function (s) { return items(s).filter(function (x) { return !x.duty; }); });
    var last = 0;
    byDay.forEach(function (list) { list.forEach(function (x) { last = Math.max(last, x.period + x.length); }); });
    rows = Math.min(rows, Math.max(last, 1));
    var hours = el('div', {}, [el('div', { style: 'height:46px' })].concat(d.periods.slice(0, rows).map(function (p) { return el('div', { 'class': 'hour' }, [el('span', { text: p.name }), p.start ? el('small', { text: p.start }) : null]); })));
    var grid = el('div', { 'class': 'grid', style: 'grid-template-columns:42px repeat(' + days.length + ',minmax(0,1fr))' }, [hours]);
    days.forEach(function (s, i) {
      var list = byDay[i], lanes = [];
      list.forEach(function (x) { var n = 0; while (lanes[n] > x.period) n++; lanes[n] = x.period + x.length; x.lane = n; });
      list.forEach(function (x) { x.wide = Math.max.apply(null, list.filter(function (y) { return y.period < x.period + x.length && x.period < y.period + y.length; }).map(function (y) { return y.lane; })) + 1; });
      grid.appendChild(el('div', { 'class': 'col' }, [
        el('button', { 'aria-current': s === today() ? 'date' : null, 'class': changed(items(s)) ? 'dot' : null, on: function () { view = saved.view = 'day'; keep(); go(s); } }, [el('b', { text: show(s, { weekday: 'short' }) }), el('div', { text: show(s, { day: 'numeric' }) })]),
        el('div', { 'class': 'rows', style: 'height:' + rows * H + 'px' }, list.map(function (x) {
          var text = [x.title, x.who].concat(x.chips.map(function (c) { return c[0]; }), x.extra.map(function (y) { return y[0]; })).filter(Boolean).join(', ');
          return el('div', { 'class': 'cell' + (x.off ? ' off' : '') + (x.wide > 1 ? ' side' : '') + (x.chips.length ? ' new' : ''), color: x.color, role: 'img', 'aria-label': text, title: text, style: 'top:' + x.period * H + 'px;height:' + x.length * H + 'px;left:' + 100 * x.lane / x.wide + '%;width:' + 100 / x.wide + '%' }, [el('b', { text: x.short })].concat([x.who, x.room, x.week].filter(Boolean).map(function (y) { return el('span', { text: y }); })));
        }))
      ]));
    });
    return grid;
  }

  function draw() {
    if (!me) return drawChooser();
    var days = daysOf(date), w = week(date), parts = [], groups = me.kind === 'class' ? d.classes[me.index].groups : [];
    parts.push(el('div', { 'class': 'tabs' }, ['day', 'week'].map(function (v) { return el('button', { 'aria-pressed': String(view === v), text: t[v], on: function () { view = saved.view = v; keep(); draw(); } }); })));
    parts.push(el('div', { 'class': 'bar' }, [
      el('button', { text: '‹', 'aria-label': t.weekBefore, on: function () { move(-1); } }),
      el('b', { text: show(days[0], { day: 'numeric', month: 'short' }) + ' – ' + show(days[days.length - 1], { day: 'numeric', month: 'short' }) + (w ? ' · ' + t.week + ' ' + w : '') }),
      el('button', { text: '›', 'aria-label': t.weekAfter, on: function () { move(1); } })
    ]));
    if (view === 'day') {
      parts.push(el('div', { 'class': 'days' }, days.map(function (s) {
        var c = changed(items(s));
        return el('button', { 'aria-pressed': String(s === date), 'class': c ? 'dot' : null, 'aria-label': show(s, { weekday: 'long', day: 'numeric', month: 'long' }) + (c ? ', ' + t.hasChanges : ''), on: function () { go(s); } }, [el('small', { text: show(s, { weekday: 'short' }) }), el('b', { text: show(s, { day: 'numeric' }) })]);
      })));
      var list = items(date), near = date === today() ? t.today + ', ' : date === add(today(), 1) ? t.tomorrow + ', ' : '';
      parts.push(el('h2', { text: near + show(date, { weekday: 'long', day: 'numeric', month: 'long' }), 'aria-live': 'polite' }));
      parts.push(list.length ? el('ul', { 'class': 'list' }, list.map(drawItem)) : el('p', { 'class': 'empty', text: holiday(date) ? holiday(date).name : t.noLessons }));
    } else {
      parts.push(drawGrid(days));
      // Breaks have no row in the grid.
      var duties = [];
      days.forEach(function (s) { items(s).forEach(function (x) { if (x.duty) duties.push(el('li', { 'class': x.off ? 'card off' : 'card' }, [el('b', { text: show(s, { weekday: 'short' }) + ' ' + x.duty }), el('p', { text: x.who })].concat(x.chips.map(chip)))); }); });
      if (duties.length) parts.push(el('h2', { text: t.duties }), el('ul', { 'class': 'list' }, duties));
    }
    if (view === 'day' ? date < d.from || date > d.to : days[0] < d.from || days[days.length - 1] > d.to)
      parts.push(el('p', { 'class': 'soft', text: fill(t.changesFor, { from: show(d.from, { day: 'numeric', month: 'short' }), to: show(d.to, { day: 'numeric', month: 'short' }) }) }));
    if (groups.length) {
      var off = hidden(), box = el('details', {}, [
        el('summary', { text: t.groups + (off.length ? ' (' + groups.filter(function (g) { return off.indexOf(g) < 0; }).join(', ') + ')' : '') }),
        el('p', { 'class': 'soft', text: t.groupsHint }),
        el('div', { 'class': 'groups' }, groups.map(function (g) {
          var is = off.indexOf(g) < 0;
          return el('button', { text: g, 'aria-pressed': String(is), on: function () {
            saved.hidden = saved.hidden || {};
            saved.hidden[me.name] = is ? off.concat([g]) : off.filter(function (x) { return x !== g; });
            keep();
            draw();
          } });
        }))
      ]);
      box.open = !!draw.open;
      box.addEventListener('toggle', function () { draw.open = box.open; });
      parts.push(box);
    }
    parts.push(footer());
    // Drawing again replaces every button. The keyboard goes back to the same one, or to the first one below the header.
    var label = function (b) { return b.getAttribute('aria-label') || b.textContent; };
    var old = document.activeElement, before = old && old.tagName === 'BUTTON' && app.contains(old) ? label(old) : null;
    app.textContent = '';
    app.appendChild(el('header', {}, [el('p', { text: d.school }), el('div', {}, [el('h1', { text: me.name }), el('button', { text: t.other, on: function () { me = null; draw(); } })])]));
    app.appendChild(el('main', {}, parts));
    if (before !== null) ([].filter.call(app.querySelectorAll('button'), function (b) { return label(b) === before; })[0] || app.querySelector('main button')).focus();
  }

  /** Phones keep pages for days. Ask the page's own address for a newer version, and load it if there is one. */
  var asked = 0;
  function refresh() {
    if (location.protocol.indexOf('http') !== 0 || !window.fetch || Date.now() - asked < 60000) return;
    asked = Date.now();
    fetch(location.href.split('#')[0], { cache: 'reload' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (text) {
      var other = new DOMParser().parseFromString(text, 'text/html').getElementById('data');
      var made = other ? JSON.parse(other.textContent).data.made : 0;
      // A cache on the way may answer the reload with the old page, so try each version once.
      if (made <= d.made || sessionStorage.getItem(KEY) === String(made)) return;
      sessionStorage.setItem(KEY, String(made));
      location.reload();
    }).catch(function () { /* offline, the page still works */ });
  }

  var drawn = today();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    if (drawn !== today()) { drawn = today(); if (me) { date = startDate(); draw(); } }
    refresh();
  });
  window.addEventListener('hashchange', fromAddress);
  if (!fromAddress()) {
    var i = saved.me ? find(saved.me.kind, saved.me.name) : -1;
    if (i >= 0) choose(saved.me.kind, i); else draw();
  }
  refresh();
})();
`;
