/* =========================================================
   Habits that tick themselves, and Days that guesses what you did.
   - habit.auto = null (by hand)
       { src: 'cat', cat: activity id, min: minutes, from: dayKey }
           at least that long in ColorTracker that day (sleep: the night
           that ended that day)
       { src: 'phone', after: minutes after midnight, from: dayKey }
           Android app: under 5 minutes on the phone from then until 4 am
   - It only ever ticks. A day you ticked or unticked by hand is left
     alone, and nothing before "from" (the day you switched it on) changes.
   - Checked shortly after every change, for the last 7 days, because a
     watch or another device can deliver a day late.
   ========================================================= */

const AUTO_BACK = 7;               // days
const AUTO_GRACE = 5 * MIN;        // a quick look at the clock isn't "using the phone"
const AUTO_NIGHT_END = 28 * 60;    // 4 am the next day
let autoTimer = 0;

function autoSoon() { clearTimeout(autoTimer); autoTimer = setTimeout(runAutoHabits, 1200); }      // called by save()
function autoDone(h, k, nights) {
  const a = h.auto, day = keyToMs(k);
  if (a.src === 'cat') {
    if (isSleepCat(a.cat)) { const n = nights.find(function (x) { return x.key === k; }); return !!n && n.asleep >= a.min; }
    const ms = ctSegs(day, Math.min(addDays(day, 1), now())).reduce(function (n, s) { return n + (s.cat === a.cat ? s.end - s.start : 0); }, 0);
    return ms >= a.min * MIN;
  }
  if (a.src === 'phone') {
    if (!IN_APP || !appInfo.usage) return false;
    const from = day + a.after * MIN, to = day + AUTO_NIGHT_END * MIN;
    if (now() < to) return false;                                        // the night isn't over
    const raw = phRead(from, to);
    if (!raw.first || raw.first > from) return false;                    // wasn't tracking yet
    return raw.s.reduce(function (n, x) { return n + Math.min(x[2], to) - Math.max(x[1], from); }, 0) < AUTO_GRACE;
  }
  return false;
}
function runAutoHabits() {
  const list = liveHabits().filter(function (h) { return h.auto; });
  if (!list.length || ctDrag) return;
  const ticked = [];
  withCtIndex(function () {
    const nights = list.some(function (h) { return h.auto.src === 'cat' && isSleepCat(h.auto.cat); }) ? buildNights() : [];
    list.forEach(function (h) {
      for (let i = 0; i < AUTO_BACK; i++) {
        const k = dayKey(addDays(midnight(now()), -i));
        if (h.done[k] || k < h.auto.from || !autoDone(h, k, nights)) continue;
        h.done[k] = { on: true, at: now(), auto: true };
        h.updatedAt = now();
        if (ticked.indexOf(h.name) === -1) ticked.push(h.name);
      }
    });
  });
  if (!ticked.length) return;
  save();
  if (view === 'habits') renderHabits();
  if (sheetCtx && sheetCtx.type === 'habit' && !$('sheet').contains(document.activeElement)) refreshSheet(habitSheetHTML(sheetHabit()));
  toast('Ticked by itself: ' + ticked.join(', '));
}

// ---------- the "Ticks itself" card in a habit's details ----------
function autoText(h) {
  const a = h.auto;
  if (!a) return '';
  if (a.src === 'phone') return 'no phone after ' + fmtTime(midnight(now()) + a.after * MIN);
  return catName(a.cat) + ' ' + fmtMins(a.min);
}
function autoCardHTML(h) {
  const a = h.auto || {};
  function pick(on, action, attr, label) { return '<button class="pick' + (on ? ' on' : '') + '" data-action="' + action + '" ' + attr + ' aria-pressed="' + !!on + '">' + label + '</button>'; }
  let body = '';
  if (a.src === 'cat') {
    body = '<select id="hAutoCat" class="text-input" aria-label="Activity">' + liveCats().filter(function (c) { return !c.oneoff; }).map(function (c) {
        return '<option value="' + c.id + '"' + (c.id === a.cat ? ' selected' : '') + '>' + esc(c.name) + '</option>';
      }).join('') + '</select><p class="small">for at least</p><div class="pickrow wrap">' + (isSleepCat(a.cat) ? [360, 420, 450, 480, 540] : [10, 20, 30, 45, 60, 90, 120]).map(function (m) { return pick(a.min === m, 'hautomin', 'data-m="' + m + '"', fmtMins(m)); }).join('') + '</div>';
  } else if (a.src === 'phone') {
    body = '<p class="small">Phone put away from</p><div class="pickrow wrap">' + [1320, 1350, 1380, 1410, 1440].map(function (m) { return pick(a.after === m, 'hautoafter', 'data-m="' + m + '"', fmtTime(midnight(now()) + m * MIN)); }).join('') + '</div><p class="small">until 4 am. Under 5 minutes doesn\'t count.</p>';
  }
  return '<div class="hcard hauto"><p class="label">Ticks itself</p><div class="pickrow wrap">' + pick(!h.auto, 'hauto', 'data-s=""', 'No, by hand') + pick(a.src === 'cat', 'hauto', 'data-s="cat"', 'From ColorTracker') +
    (IN_APP || a.src === 'phone' ? pick(a.src === 'phone', 'hauto', 'data-s="phone"', 'No phone at night') : '') + '</div>' + body +
    (a.src === 'phone' && !(IN_APP && appInfo.usage) ? '<p class="small">Works in the Android app, with phone tracking on.</p>' : '') + '</div>';
}
function autoSet(h, a) { h.auto = a; h.updatedAt = now(); delete h.example; save(); renderHabits(); refreshSheet(habitSheetHTML(h)); }
actions.hauto = function (el) {
  const h = sheetHabit(), s = el.dataset.s;
  if (!h || (h.auto || {}).src === s) return;
  if (!s) { autoSet(h, null); return; }
  if (s === 'phone') { autoSet(h, { src: 'phone', after: 1380, from: dayKey() }); return; }
  // start with the activity whose name fits the habit ("Badminton 1 h" → Badminton), or else the same kind
  const name = h.name.toLowerCase(), cats = liveCats().filter(function (c) { return !c.oneoff; });
  const kind = guessKind(h.name, false).kind;
  const c = cats.find(function (x) { return name.indexOf(x.name.toLowerCase()) !== -1; }) || cats.find(function (x) { return catKind(x.id) === kind; }) || cats[0];
  autoSet(h, { src: 'cat', cat: c.id, min: c.sleep ? 420 : 30, from: dayKey() });
};
actions.hautomin = function (el) { const h = sheetHabit(); if (h) autoSet(h, Object.assign({}, h.auto, { min: Number(el.dataset.m) })); };
actions.hautoafter = function (el) { const h = sheetHabit(); if (h) autoSet(h, Object.assign({}, h.auto, { after: Number(el.dataset.m) })); };
$('sheet').addEventListener('change', function (e) {
  const h = sheetHabit();
  if (e.target.id !== 'hAutoCat' || !h) return;
  const c = e.target.value, sleep = isSleepCat(c);
  autoSet(h, Object.assign({}, h.auto, { cat: c, min: sleep ? 420 : isSleepCat(h.auto.cat) ? 30 : h.auto.min }));
});

// ---------- Days: what the app already knows you did ----------
// Only a hint (a dashed chip): nothing is ticked until you tap it.
const SPORT_WORDS = /badminton|cricket|football|soccer|tennis|basketball|volleyball|kabaddi|swim|hockey|table tennis|sport/i;
function dayGuesses(k) {
  const from = keyToMs(k), out = {};
  const segs = ctSegs(from, Math.min(addDays(from, 1), now()));
  if (!segs.length) return out;
  const m = {};
  function add(id, s) { m[id] = (m[id] || 0) + (s.end - s.start) / MIN; }
  segs.forEach(function (s) {
    const c = findCat(s.cat) || {}, r = state.ranges.find(function (x) { return x.id === s.id; }) || {};
    const words = (c.name || '') + ' ' + (r.note || '') + ' ' + (r.label || '');
    if (s.kind === 'workout') add(SPORT_WORDS.test(words) ? 'sport' : 'exercise', s);
    else if (s.kind === 'productive') add(c.sub === 'work' ? 'work' : c.sub === 'project' ? 'made' : 'study', s);
    else if (s.kind === 'social') add(/family|home|ghar|mom|dad/i.test(words) ? 'family' : 'friends', s);
    else if (s.kind === 'waste') add('scrolled', s);
    else if (s.kind === 'travel') add('out', s);
  });
  const need = { sport: 20, exercise: 15, work: 60, made: 60, study: 60, family: 45, friends: 45, scrolled: 60, out: 45 };
  for (const id in m) if (m[id] >= need[id]) out[id] = true;
  return out;
}
