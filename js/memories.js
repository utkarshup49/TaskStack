/* =========================================================
   Days: memories (v0.21). One card with a day from your past.
   First choice: this date in earlier years, then 1, 3 and 6 months ago,
   then other days you wrote something about, then days where only the
   app's own data says something (tasks finished, time tracked).
   "Another" goes to the next one. It changes by itself every day.
   Kind on purpose: days rated Bad or Awful are never brought up here, and
   the text of a day you never rated isn't quoted.
   ========================================================= */

let memStep = 0;            // how many times "Another" was tapped
const MEM_MIN_AGE = 6;      // days: anything newer is still in the 7-day strip

function memoryDays() {
  const today = midnight(now());
  const newest = dayKey(addDays(today, -MEM_MIN_AGE));
  const entries = {};
  state.days.forEach(function (d) { if (!d.deleted && DAY_KEY_RE.test(d.id)) entries[d.id] = d; });
  const libDays = {};
  if (typeof liveLibrary === 'function') liveLibrary().forEach(function (x) { x.days.forEach(function (k) { libDays[k] = true; }); });
  function low(k) { return entries[k] && entries[k].mood && entries[k].mood <= 2; }
  const words = [], numbers = [];
  const seen = {};
  function add(list, k) { if (k <= newest && !seen[k] && !low(k)) { seen[k] = true; list.push(k); } }
  Object.keys(entries).forEach(function (k) { const e = entries[k]; if ((e.main || '').trim() || (e.good || '').trim() || (e.did || []).length || (e.mood >= 3 && (e.note || '').trim())) add(words, k); });
  Object.keys(libDays).forEach(function (k) { add(words, k); });
  completedItems().forEach(function (x) { if (!x.t.example) add(numbers, dayKey(x.at)); });
  liveRanges().forEach(function (r) { add(numbers, dayKey(r.start)); });
  // a mix that stays the same all day and changes tomorrow
  const salt = dayKey();
  function mix(list) { return list.sort(function (a, b) { return hashText(a + salt) < hashText(b + salt) ? -1 : 1; }); }
  const all = mix(words).concat(mix(numbers));
  const special = [];
  const d0 = new Date(today);
  for (let y = 1; y <= 10; y++) special.push(dayKey(new Date(d0.getFullYear() - y, d0.getMonth(), d0.getDate())));
  [1, 3, 6].forEach(function (m) { special.push(dayKey(addMonths(today, -m))); });
  const first = special.filter(function (k) { return all.indexOf(k) !== -1; });
  return first.concat(all.filter(function (k) { return first.indexOf(k) === -1; }));
}
function memoryAgo(k) {
  const a = new Date(keyToMs(k)), b = new Date(midnight(now()));
  const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  if (a.getDate() === b.getDate() && months >= 1) {
    if (months % 12 === 0) return months === 12 ? '1 year ago today' : months / 12 + ' years ago today';
    return months === 1 ? '1 month ago today' : months + ' months ago today';
  }
  return Math.round((b - a) / DAY) + ' days ago';
}
function memoryCardHTML() {
  const list = memoryDays();
  if (!list.length) return '<div class="card dy-mem dy-nomem"><h3>Memories</h3><p class="small">Days you fill in come back here later: last month, last year, or a good one at random.</p></div>';
  const k = list[memStep % list.length];
  const e = dayEntry(k) || {};
  const did = (e.did || []).map(findDayAct).filter(Boolean);
  const facts = dyFacts(k);
  const items = typeof libOnDay === 'function' ? libOnDay(k) : [];
  const note = e.mood >= 3 ? (e.note || '').trim() : '';
  return '<div class="card dy-mem"' + (e.mood ? ' style="--mc:var(--mood' + e.mood + ')"' : '') + '><div class="dy-memtop"><h3>' + memoryAgo(k) + '</h3><span class="small">' + esc(ctDate(keyToMs(k))) + '</span></div>' +
    ((e.main || '').trim() ? '<p class="dy-memmain">' + (e.mood ? MOODS[e.mood - 1] + ' ' : '') + esc(e.main) + '</p>' : e.mood ? '<p class="dy-memmain">' + MOODS[e.mood - 1] + ' ' + DAY_MOOD_NAMES[e.mood - 1] + ' day</p>' : '') +
    (dyGoodLines(e).length ? '<p class="dy-memgood">🌟 ' + dyGoodLines(e).map(esc).join('<br>🌟 ') + '</p>' : '') +
    (did.length ? '<p class="dy-memdid">' + did.map(function (a) { return esc(a.icon + ' ' + a.name); }).join(' · ') + '</p>' : '') +
    (items.length ? '<p class="dy-memdid">' + items.map(function (x) { return libKind(x.kind).icon + ' ' + esc(x.title) + (x.rating ? ' ' + '★'.repeat(x.rating) : ''); }).join(' · ') + '</p>' : '') +
    (note ? '<p class="dy-memnote">' + esc(note.length > 180 ? note.slice(0, 178).trim() + '…' : note) + '</p>' : '') +
    (facts.length ? '<p class="small">' + facts.map(esc).join(' · ') + '</p>' : '') +
    '<div class="row"><button class="btn small" data-action="dyopen" data-day="' + k + '">Open this day</button>' +
    (list.length > 1 ? '<button class="btn small" data-action="memnext">Another</button>' : '') + '</div></div>';
}
actions.memnext = function () { dyFlush(); memStep++; renderDays(true); };
