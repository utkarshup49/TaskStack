/* =========================================================
   ColorTracker → Phone (Android app only).
   - The app keeps a list of every app you opened, exactly from when to
     when (Phone.kt). It stays on the phone; this page only reads it.
   - The page: a day with its total, pickups, hours and apps. Tap an app
     to see every single time you opened it, to the second.
   - Each app counts as one of your activities (settings.phoneApps, or a
     guess from KNOWN_APPS below). With "Fill ColorTracker by itself" on,
     phone use of phoneMin minutes or more is painted into EMPTY time.
     Time you painted yourself is never touched. state.ui.phoneTo
     remembers up to when it has been painted, so what you delete stays deleted.
   - Sleep: the longest stretch at night without the phone is offered as
     sleep. It is only a guess, so it is never painted without a tap.
   ========================================================= */

let phSel = 0;                       // the day shown (its midnight)
let phCache = {};                    // key → data read from the app
const PH_JOIN = 3 * MIN;             // two stretches of the same activity this close become one block

// What common apps are, by a piece of their package name: kind (kinds.js), or '' = could be anything, so ask.
const KNOWN_APPS = [
  ['com.google.android.youtube', ''], ['chrome', ''], ['sbrowser', ''], ['firefox', ''], ['browser', ''], ['youtube.music', 'leisure'], ['instagram', 'waste'], ['com.facebook.katana', 'waste'], ['snapchat', 'waste'], ['musically', 'waste'],
  ['twitter', 'waste'], ['reddit', 'waste'], ['threads', 'waste'], ['pinterest', 'waste'], ['sharechat', 'waste'], ['moj', 'waste'],
  ['whatsapp', 'social'], ['telegram', 'social'], ['orca', 'social'], ['discord', 'social'], ['dialer', 'social'], ['incallui', 'social'], ['truecaller', 'social'],
  ['netflix', 'leisure'], ['hotstar', 'leisure'], ['amazon.avod', 'leisure'], ['jio.media', 'leisure'], ['sonyliv', 'leisure'], ['crunchyroll', 'leisure'], ['spotify', 'leisure'], ['chess', 'leisure'],
  ['classroom', 'productive'], ['docs.editors', 'productive'], ['office', 'productive'], ['adobe.reader', 'productive'], ['github', 'productive'], ['anki', 'productive'], ['ichi2', 'productive'],
  ['notion', 'productive'], ['leetcode', 'productive'], ['coursera', 'productive'], ['udemy', 'productive'], ['linkedin', 'productive'], ['com.google.android.gm', 'productive'],
  ['anthropic.claude', 'productive'], ['openai.chatgpt', 'productive'], ['strava', 'workout'],
  ['blinkit', 'selfcare'], ['zomato', 'selfcare'], ['swiggy', 'selfcare'], ['ubercab', 'travel'], ['olacabs', 'travel'], ['apps.maps', 'travel'], ['rapido', 'travel']
];
// Android's own app types (ApplicationInfo.category), for apps not in the list.
const APP_TYPES = { 0: 'leisure', 1: 'leisure', 2: 'leisure', 4: 'waste', 7: 'productive' };

// ---------- reading ----------
function phRead(from, to) {
  try { return JSON.parse(APP.phone(String(from), String(to))); } catch (e) { return { s: [], m: [], apps: {}, first: 0 }; }
}
function phKindGuess(pkg, type) {
  const hit = KNOWN_APPS.find(function (k) { return pkg.indexOf(k[0]) !== -1; });
  return hit ? hit[1] : (APP_TYPES[type] || '');
}
// The activity an app counts as, or null (= not painted).
function phCatOf(pkg, type) {
  if (pkg.indexOf('utkarshup49.taskstack') !== -1) return null;      // looking at TaskStack isn't an activity
  const set = (state.settings.phoneApps || {})[pkg];
  if (set === 'none') return null;
  const own = set ? findCat(set) : null;
  if (own && !own.deleted) return own;
  const kind = phKindGuess(pkg, type);
  return kind ? liveCats().find(function (c) { return catKind(c.id) === kind && !c.oneoff; }) || null : null;
}
// Not decided yet, and it could be good or bad (YouTube, a browser): the page asks.
function phUnsure(a) { return a.name !== 'TaskStack' && !(state.settings.phoneApps || {})[a.pkg] && a.ms >= 5 * MIN && !phCatOf(a.pkg, a.type); }
// One day, added up.
function phDay(day) {
  const end = addDays(day, 1);
  const raw = phRead(day, end);
  const apps = {};
  const hours = [];
  for (let h = 0; h < 24; h++) hours.push({ total: 0, apps: {} });
  let total = 0, first = null, last = null, longest = null;
  raw.s.forEach(function (x) {
    const pkg = x[0], a = Math.max(x[1], day), b = Math.min(x[2], end);
    if (b <= a) return;
    const info = raw.apps[pkg] || {};
    const app = apps[pkg] || (apps[pkg] = { pkg: pkg, name: info.n || pkg, type: info.c, ms: 0, long: 0, list: [] });
    app.ms += b - a;
    app.long = Math.max(app.long, b - a);
    app.list.push([a, b]);
    total += b - a;
    if (first === null) first = a;
    last = b;
    if (!longest || b - a > longest.ms) longest = { ms: b - a, name: app.name, start: a };
    let t = a;
    while (t < b) {                                   // spread over the hours it touches
      const h = Math.min(23, Math.floor((t - day) / HOUR));
      const next = Math.min(b, day + (h + 1) * HOUR);
      hours[h].total += next - t;
      hours[h].apps[pkg] = (hours[h].apps[pkg] || 0) + next - t;
      t = next;
    }
  });
  const list = Object.keys(apps).map(function (k) { return apps[k]; }).sort(function (a, b) { return b.ms - a.ms; });
  return { day: day, apps: list, total: total, first: first, last: last, longest: longest, hours: hours, begins: raw.first,
    pickups: raw.m.filter(function (m) { return m[0] === 18; }).length };
}

// ---------- painting ColorTracker ----------
// Phone use between two moments as blocks, one per stretch of the same activity.
function phBlocks(from, to) {
  const raw = phRead(from, to);
  const out = [];
  raw.s.forEach(function (x) {
    const c = phCatOf(x[0], (raw.apps[x[0]] || {}).c);
    if (!c) return;
    const a = Math.max(x[1], from), b = Math.min(x[2], to);
    const last = out[out.length - 1];
    if (last && last.cat === c.id && a - last.end <= PH_JOIN) { last.end = Math.max(last.end, b); last.used += b - a; }
    else if (b > a) out.push({ cat: c.id, start: a, end: b, used: b - a });
  });
  return out;
}
// Only what fits into empty time, whole minutes, long enough to matter.
function phFree(blocks) {
  const min = (state.settings.phoneMin || 5) * MIN;
  const out = [];
  blocks.forEach(function (b) {
    if (b.used < min) return;
    const s = Math.round(b.start / MIN) * MIN, e = Math.round(b.end / MIN) * MIN;
    gapsIn(s, e).forEach(function (g) { if (g.end - g.start >= Math.min(min, 3 * MIN)) out.push({ start: g.start, end: g.end, cat: b.cat }); });
  });
  return out;
}
// Called when the app has read new phone use.
function phFill() {
  const ui = state.ui;
  if (!ui.phoneFill || !appInfo.usage || ctDrag || ui.ctLive) return;
  const to = now() - PH_JOIN;
  const from = ui.phoneTo || midnight(now());
  if (to - from < MIN) return;
  const blocks = phBlocks(from, to);
  // Still going on? Leave it for next time, so it becomes one block instead of two.
  const last = blocks[blocks.length - 1];
  const open = last && to - last.end < PH_JOIN ? blocks.pop() : null;
  const pieces = phFree(blocks);
  ui.phoneTo = open ? open.start : to;
  const ms = pieces.length ? bulkPaint(pieces, 'Added phone use') : 0;
  save();
  if (ms) toast('Phone use added to ColorTracker: ' + fmtMins(ms / MIN), { undo: true });
}
function phoneNews() {                 // app.js: the app has just updated its list
  phCache = {};
  if (!appInfo.usage) { if (view === 'colortracker') renderColor(); return; }
  phFill();
  if (view === 'colortracker' && !ctDrag && !sheetOpen()) renderColor();
}

// Phone use inside an empty stretch of the day, for "Fill the gaps": { cat, share (0-1), text }.
function phInGap(g) {
  const raw = phRead(g.start, g.end), sums = {}, cats = {};
  raw.s.forEach(function (x) {
    const ms = Math.min(x[2], g.end) - Math.max(x[1], g.start);
    if (ms <= 0) return;
    sums[x[0]] = (sums[x[0]] || 0) + ms;
    const c = phCatOf(x[0], (raw.apps[x[0]] || {}).c);
    if (c) cats[c.id] = (cats[c.id] || 0) + ms;
  });
  const top = Object.keys(sums).filter(function (p) { return sums[p] >= 2 * MIN; }).sort(function (a, b) { return sums[b] - sums[a]; }).slice(0, 2);
  if (!top.length) return null;
  const cat = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; })[0] || null;
  return { cat: cat, share: cat ? cats[cat] / (g.end - g.start) : 0, text: 'phone: ' + top.map(function (p) { return raw.apps[p].n + ' ' + fmtMins(sums[p] / MIN); }).join(', ') };
}

// ---------- sleep, guessed from the phone lying still ----------
function phSleepGuess(day) {
  const from = day - 4 * HOUR, to = Math.min(now(), day + 15 * HOUR);       // 8 pm the evening before … 3 pm
  if (to < day + 4 * HOUR) return null;
  const uses = phRead(from, to).s;
  let best = null;
  for (let i = 1; i < uses.length; i++) {
    const a = uses[i - 1][2], b = uses[i][1];
    if (b - a >= 3 * HOUR && (!best || b - a > best.end - best.start)) best = { start: a, end: b };
  }
  if (!best) return null;
  best.start = Math.round(best.start / MIN) * MIN;
  best.end = Math.round(best.end / MIN) * MIN;
  const free = gapsIn(best.start, best.end).reduce(function (n, g) { return n + g.end - g.start; }, 0);
  return free >= 0.8 * (best.end - best.start) ? best : null;               // already painted? then say nothing
}
function phSleepHTML(day) {
  const s = phSleepGuess(day);
  if (!s || state.ui.phNoSleep === dayKey(day)) return '';
  return '<div class="ph-sleep"><span>😴</span><p><b>Asleep ' + fmtTime(s.start) + ' to ' + fmtTime(s.end) + '?</b><small>Your phone lay still for ' + fmtMins((s.end - s.start) / MIN) + '.</small></p>' +
    '<button class="btn small primary" data-action="phsleep" data-s="' + s.start + '" data-e="' + s.end + '">Add</button>' +
    '<button class="icon-btn sm" data-action="phnosleep" data-day="' + dayKey(day) + '" aria-label="Not sleep">×</button></div>';
}
actions.phsleep = function (el) {
  const ms = bulkPaint([{ start: Number(el.dataset.s), end: Number(el.dataset.e), cat: sleepCatId() }], 'Added sleep');
  renderColor();
  toast(ms ? 'Sleep added: ' + fmtMins(ms / MIN) : 'That time is already painted.', { undo: !!ms });
};
actions.phnosleep = function (el) { state.ui.phNoSleep = el.dataset.day; save(); renderColor(); };
// The same offer above the Paint grid, so last night is one tap.
function renderPhoneTip() {
  const box = $('ctPhoneTip');
  if (box) box.innerHTML = IN_APP && appInfo.usage && !state.ui.ctLive ? phSleepHTML(midnight(now())) : '';
}

// ---------- the page ----------
function phExact(ms) {                  // 1h 04m, 12m 30s, 45s
  const s = Math.round(ms / 1000);
  if (s < 60) return s + 's';
  if (s < 3600) return Math.floor(s / 60) + 'm ' + ('0' + s % 60).slice(-2) + 's';
  return Math.floor(s / 3600) + 'h ' + ('0' + Math.floor(s % 3600 / 60)).slice(-2) + 'm';
}
function phClock(t) { return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }); }
function phIcon(pkg) { return '<img class="ph-ic" src="__icon/' + esc(pkg) + '" alt="" loading="lazy">'; }
function phAskHTML() {
  return '<div class="card ph-ask"><h2>Phone</h2><p>See every app you opened today: the exact time, how long, and how often. It can also fill in ColorTracker for you.</p>' +
    '<p class="small">The list stays on this phone. Only blocks painted in ColorTracker are synced, like any other block.</p>' +
    '<button class="btn primary" data-action="phallow">Turn on phone tracking</button>' +
    '<ol class="small ph-steps"><li>Find <b>TaskStack</b> in the list and switch it on. Then come back.</li>' +
    '<li>The switch is grey, or it says "Restricted setting"? Tap <button class="linkbtn" data-action="phinfo">App info</button> → ⋮ (top right) → <b>Allow restricted settings</b>. Then try again. Android does this to apps that don\'t come from the Play Store.</li></ol></div>';
}
actions.phallow = function () { APP.usageSettings(); };
actions.phinfo = function () { APP.appInfo(); };

function phWeekHTML() {
  const today = midnight(now());
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(today, -i), k = 'w' + d;
    if (phCache[k] === undefined || i === 0) phCache[k] = phDay(d).total;
    days.push([d, phCache[k]]);
  }
  const max = Math.max.apply(null, days.map(function (d) { return d[1]; }).concat([HOUR]));
  return '<div class="ph-week">' + days.map(function (d) {
    return '<button class="' + (d[0] === phSel ? 'on' : '') + '" data-action="phday" data-d="' + d[0] + '" aria-pressed="' + (d[0] === phSel) + '" aria-label="' + esc(ctDate(d[0]) + ', ' + fmtMins(d[1] / MIN)) + '">' +
      '<em>' + (d[1] ? fmtMins(d[1] / MIN) : '–') + '</em><span><i style="height:' + (d[1] / max * 100).toFixed(1) + '%"></i></span><small>' + (d[0] === today ? 'Today' : new Date(d[0]).toLocaleDateString([], { weekday: 'short' })) + '</small></button>';
  }).join('') + '</div>';
}
function phHoursHTML(d) {
  const colour = {};
  d.apps.forEach(function (a) { const c = phCatOf(a.pkg, a.type); colour[a.pkg] = c ? c.color : 'var(--muted)'; });
  const cols = d.hours.map(function (h, i) {
    const list = Object.keys(h.apps).sort(function (a, b) { return h.apps[b] - h.apps[a]; });
    const from = fmtTime(d.day + i * HOUR), to = fmtTime(d.day + (i + 1) * HOUR);
    const lines = list.slice(0, 4).map(function (p) { return d.apps.find(function (a) { return a.pkg === p; }).name + ' ' + phExact(h.apps[p]); });
    return { tip: tipAttr.apply(null, [from + ' to ' + to, h.total ? phExact(h.total) + ' on the phone' : 'Phone not used'].concat(lines)),
      segs: list.map(function (p) { return [h.apps[p] / MIN, colour[p]]; }) };
  });
  return chartHTML({ cols: cols, hi: 60, ticks: [0, 30, 60], fmt: function (v) { return v ? v + 'm' : '0'; }, h: 130,
    xl: d.hours.map(function (h, i) { return i % 6 === 0 ? new Date(d.day + i * HOUR).toLocaleTimeString([], { hour: 'numeric' }) : ''; }) });
}
function renderPhone() {
  const box = $('ctPhone');
  if (!appInfo.usage) { box.innerHTML = phAskHTML(); return; }
  const today = midnight(now());
  if (!phSel || phSel > today) phSel = today;
  const d = phDay(phSel);
  const isToday = phSel === today;
  let html = '<div class="ct-nav ph-nav"><button class="icon-btn" data-action="phstep" data-d="-1" aria-label="Previous day"' + (d.begins && phSel <= d.begins ? ' disabled' : '') + '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
    '<div class="ph-title"><h2>' + (isToday ? 'Today' : esc(ctDate(phSel))) + '</h2></div>' +
    '<button class="icon-btn" data-action="phstep" data-d="1" aria-label="Next day"' + (isToday ? ' disabled' : '') + '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></button></div>';
  html += phSleepHTML(phSel);
  if (!d.apps.length) {
    html += '<div class="card ph-none"><p>' + (d.begins && phSel < d.begins ? 'Tracking hadn\'t started yet.' : isToday ? 'Nothing yet today. If you just turned it on, use another app for a minute and come back.' : 'The phone wasn\'t used that day.') + '</p></div>';
  } else {
    html += '<div class="st-tiles ph-tiles">' +
      '<div class="st-tile"><span class="st-l">On the phone</span><b>' + fmtMins(d.total / MIN) + '</b><small>' + fmtTime(d.first) + ' to ' + fmtTime(d.last) + '</small></div>' +
      '<div class="st-tile"><span class="st-l">Unlocked</span><b>' + d.pickups + '×</b><small>' + (d.pickups ? 'every ' + fmtMins((d.last - d.first) / MIN / d.pickups) + ' or so' : 'no unlocks noted') + '</small></div>' +
      '<div class="st-tile"><span class="st-l">Longest in one go</span><b>' + phExact(d.longest.ms) + '</b><small>' + esc(d.longest.name) + ', ' + fmtTime(d.longest.start) + '</small></div>' +
      '<div class="st-tile"><span class="st-l">Apps opened</span><b>' + d.apps.reduce(function (n, a) { return n + a.list.length; }, 0) + '×</b><small>' + d.apps.length + ' different apps</small></div></div>';
    html += '<div class="st-card"><h3>Hour by hour <small>tap or slide</small></h3>' + phHoursHTML(d) + '</div>';
    html += '<div class="st-card ph-apps"><h3>Apps <small>tap one for every time you opened it</small></h3><ul>' + d.apps.slice(0, state.ui.phAll ? 999 : 12).map(function (a) {
      const c = phCatOf(a.pkg, a.type);
      return '<li><button data-action="phapp" data-pkg="' + esc(a.pkg) + '">' + phIcon(a.pkg) + '<span class="ph-n"><b>' + esc(a.name) + '</b><small>' + (c ? '<i style="background:' + c.color + '"></i>' + esc(c.name) + ' · ' : phUnsure(a) ? '<u>Counts as?</u> · ' : '') + a.list.length + '× · longest ' + phExact(a.long) + '</small>' +
        '<span class="ph-bar"><i style="width:' + (a.ms / d.apps[0].ms * 100).toFixed(1) + '%;background:' + (c ? c.color : 'var(--muted)') + '"></i></span></span><em>' + phExact(a.ms) + '</em></button></li>';
    }).join('') + '</ul>' + (d.apps.length > 12 ? '<button class="linkbtn" data-action="phall">' + (state.ui.phAll ? 'Show fewer' : 'Show all ' + d.apps.length) + '</button>' : '') + '</div>';
  }
  html += '<div class="st-card"><h3>Last 7 days</h3>' + phWeekHTML() + '</div>' + phTrendHTML(d.begins);
  html += phFillHTML(d);
  box.innerHTML = '<div class="ph-body">' + html + '</div>';
}
// Seven whole days against the seven before: which apps went up, which went down.
function phSums(from, to) {
  const raw = phRead(from, to), sums = {}, names = {};
  let total = 0;
  raw.s.forEach(function (x) {
    const ms = Math.min(x[2], to) - Math.max(x[1], from);
    if (ms <= 0) return;
    sums[x[0]] = (sums[x[0]] || 0) + ms;
    names[x[0]] = (raw.apps[x[0]] || {}).n || x[0];
    total += ms;
  });
  return { sums: sums, names: names, total: total };
}
function phDelta(ms) {                  // a day, against the week before
  const m = Math.round(ms / MIN);
  return m === 0 ? '<span class="ph-d">same</span>' : '<span class="ph-d ' + (m < 0 ? 'down' : 'up') + '">' + (m < 0 ? '↓ ' : '↑ ') + fmtMins(Math.abs(m)) + '</span>';
}
function phTrendHTML(begins) {
  const today = midnight(now()), a = addDays(today, -7), b = addDays(today, -14);
  if (!begins || begins > addDays(b, 1)) return '';                      // needs two whole weeks
  const now7 = phSums(a, today), old7 = phSums(b, a);
  const list = Object.keys(Object.assign({}, now7.sums, old7.sums)).map(function (p) {
    return { pkg: p, name: now7.names[p] || old7.names[p], ms: (now7.sums[p] || 0) / 7, diff: ((now7.sums[p] || 0) - (old7.sums[p] || 0)) / 7 };
  }).filter(function (x) { return Math.abs(x.diff) >= MIN / 2; }).sort(function (x, y) { return Math.abs(y.diff) - Math.abs(x.diff); }).slice(0, 6);
  return '<div class="st-card"><h3>This week vs last <small>a day, on average</small></h3>' +
    '<p class="ph-avg"><b>' + fmtMins(now7.total / 7 / MIN) + '</b> on the phone ' + phDelta((now7.total - old7.total) / 7) + '</p>' +
    '<ul class="ph-trend">' + list.map(function (x) { return '<li>' + phIcon(x.pkg) + '<span>' + esc(x.name) + '</span><em>' + fmtMins(x.ms / MIN) + '</em>' + phDelta(x.diff) + '</li>'; }).join('') + '</ul></div>';
}
// One app over the last 14 days.
function phAppDaysHTML(pkg, color) {
  const today = midnight(now());
  const cols = [], labels = [];
  let max = 30;
  for (let i = 13; i >= 0; i--) {
    const d = addDays(today, -i);
    const list = phRead(d, addDays(d, 1)).s.filter(function (x) { return x[0] === pkg; });
    const m = list.reduce(function (n, x) { return n + Math.min(x[2], addDays(d, 1)) - Math.max(x[1], d); }, 0) / MIN;
    max = Math.max(max, m);
    cols.push({ tip: tipAttr(ctDate(d), m ? phExact(m * MIN) : 'Not opened', list.length ? 'Opened ' + list.length + (list.length === 1 ? ' time' : ' times') : ''), segs: [[m, color]] });
    labels.push(i % 3 === 1 ? String(new Date(d).getDate()) : '');
  }
  const top = max <= 60 ? Math.ceil(max / 15) * 15 : Math.ceil(max / 60) * 60;
  return '<p class="label">Last 14 days</p>' + chartHTML({ cols: cols, hi: top, ticks: [0, top / 2, top], fmt: function (v) { return v ? fmtMins(v) : '0'; }, xl: labels, h: 96 });
}
function phFillHTML(d) {
  const on = !!state.ui.phoneFill;
  const free = phFree(phBlocks(d.day, Math.min(addDays(d.day, 1), now() - PH_JOIN)));
  const ms = free.reduce(function (n, p) { return n + p.end - p.start; }, 0);
  const min = state.settings.phoneMin || 5;
  return '<div class="st-card ph-fill"><h3>Fill ColorTracker from the phone</h3>' +
    '<div class="toggle"><span>Do it by itself</span><button class="switch" role="switch" aria-checked="' + on + '" data-action="phauto" aria-label="Fill ColorTracker by itself"></button></div>' +
    '<p class="small">Phone use goes into empty time only. What you painted yourself is never changed, and what you delete stays deleted.</p>' +
    '<div class="daterow ph-min"><span class="small">Skip anything under</span>' + [3, 5, 10, 15].map(function (m) {
      return '<button class="btn small' + (m === min ? ' on' : '') + '" data-action="phmin" data-m="' + m + '" aria-pressed="' + (m === min) + '">' + m + ' min</button>';
    }).join('') + '</div>' +
    (ms ? '<button class="btn primary" data-action="phadd">Add ' + fmtMins(ms / MIN) + ' to ' + (d.day === midnight(now()) ? 'today' : esc(ctDate(d.day))) + '</button>' : '') + '</div>';
}
actions.phday = function (el) { phSel = Number(el.dataset.d); renderPhone(); };
actions.phstep = function (el) { phSel = addDays(phSel, Number(el.dataset.d)); renderPhone(); };
actions.phall = function () { state.ui.phAll = !state.ui.phAll; renderPhone(); };
actions.phmin = function (el) { state.settings.phoneMin = Number(el.dataset.m); state.settings.updatedAt = now(); save(); renderPhone(); };
actions.phauto = function () {
  state.ui.phoneFill = !state.ui.phoneFill;
  state.ui.phoneTo = midnight(now());                  // from this morning on; older days have their own Add button
  save();
  if (state.ui.phoneFill) { toast('On. Phone use will show up in ColorTracker by itself.'); phFill(); }
  renderPhone();
};
actions.phadd = function () {
  const ms = bulkPaint(phFree(phBlocks(phSel, Math.min(addDays(phSel, 1), now() - PH_JOIN))), 'Added phone use');
  renderPhone();
  toast(fmtMins(ms / MIN) + ' added to ColorTracker', { undo: true });
};

// ---------- one app: every opening, and what it counts as ----------
function phAppHTML(pkg) {
  const d = phDay(phSel);
  const a = d.apps.find(function (x) { return x.pkg === pkg; });
  if (!a) return '<h3>Not used that day</h3><div class="row"><button class="btn" data-action="close">Close</button></div>';
  const c = phCatOf(pkg, a.type);
  return '<div class="ph-head">' + phIcon(pkg) + '<div><h3>' + esc(a.name) + '</h3><p class="small">' + (phSel === midnight(now()) ? 'Today' : esc(ctDate(phSel))) + ' · ' + phExact(a.ms) + ' in ' + a.list.length + (a.list.length === 1 ? ' opening' : ' openings') + '</p></div></div>' +
    '<p class="label">Counts as</p><div class="daterow ph-cats"><button class="btn small' + (c ? '' : ' on') + '" data-action="phcat" data-pkg="' + esc(pkg) + '" data-c="none" aria-pressed="' + !c + '">Not painted</button>' +
    liveCats().filter(function (x) { return !x.oneoff && !x.sleep; }).map(function (x) {
      const on = c && c.id === x.id;
      return '<button class="btn small' + (on ? ' on' : '') + '" data-action="phcat" data-pkg="' + esc(pkg) + '" data-c="' + x.id + '" aria-pressed="' + !!on + '"><i style="background:' + x.color + '"></i>' + esc(x.name) + '</button>';
    }).join('') + '</div>' +
    phAppDaysHTML(pkg, c ? c.color : 'var(--muted)') +
    '<p class="label">Every time you opened it</p><ul class="ph-times">' + a.list.slice().reverse().map(function (x) {
      return '<li><span>' + phClock(x[0]) + ' to ' + phClock(x[1]) + '</span><b>' + phExact(x[1] - x[0]) + '</b></li>';
    }).join('') + '</ul><div class="row"><button class="btn" data-action="close">Close</button></div>';
}
actions.phapp = function (el) { openSheet({ type: 'phapp', pkg: el.dataset.pkg }, phAppHTML(el.dataset.pkg)); };
actions.phcat = function (el) {
  const map = Object.assign({}, state.settings.phoneApps);
  map[el.dataset.pkg] = el.dataset.c;
  state.settings.phoneApps = map;
  state.settings.updatedAt = now();
  save();
  refreshSheet(phAppHTML(el.dataset.pkg));
  renderPhone();
};
