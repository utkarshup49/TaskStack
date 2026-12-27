/* =========================================================
   Days (v0.21): the two-tap day.
   Tap 1 = how the day was (5 moods, each with its own colour).
   Tap 2 = what you did (Studied, Sport, Watched...).
   Under that: one line for the main thing, and "Write more" if you want.
   It works on empty days too: no score, no overdue tasks, nothing red.

   Everything is kept in state.days (one entry per date, synced):
     mood 1-5 (the same mood as Wrap up), did [activity ids],
     main (one line), note (the same text as the Journal notebook).
   state.dayActs = the activities you can tap: { id, name, icon, order, lib }.
     lib = 'watch' | 'book' | 'game': that activity can name a Library item.

   This file: the page, the last-7-days strip, the editor, the day sheet,
   editing activities. dayyear.js = the year grid, memories.js = memories,
   library.js = films, shows, books and games.
   ========================================================= */

const DAY_MOOD_NAMES = ['Awful', 'Bad', 'Okay', 'Good', 'Great'];
const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
let dyPage = 'home';        // 'home' | 'year' | 'library'
let dySel = null;           // the day being filled in on the page (null = today)
let dyMoreFor = null;       // the day whose "Write more" box is open
let dyPending = null;       // typed but not saved yet: { day, main?, note? }
let dySaveT = 0;

function liveDayActs() { return (state.dayActs || []).filter(function (a) { return !a.deleted; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }); }
function findDayAct(id) { return (state.dayActs || []).find(function (a) { return a.id === id; }); }
function dySelDay() { return dySel || dayKey(); }
function dyFilled(e) { return !!(e && (e.mood || (e.did || []).length || (e.main || '').trim() || (e.note || '').trim())); }
function dyWide() { return window.innerWidth >= 1100; }

// ---------- saving what you type ----------
function dyFlush() {
  clearTimeout(dySaveT);
  if (!dyPending) return;
  const p = dyPending;
  dyPending = null;
  const patch = {};
  if (p.main !== undefined) patch.main = p.main;
  if (p.note !== undefined) patch.note = p.note;
  setDay(p.day, patch);
}
document.addEventListener('input', function (e) {
  const what = e.target.dataset ? e.target.dataset.dy : null;
  if (what !== 'main' && what !== 'note') return;
  const day = e.target.closest('.dy-ed').dataset.day;
  if (dyPending && dyPending.day !== day) dyFlush();
  dyPending = dyPending || { day: day };
  dyPending[what] = e.target.value;
  clearTimeout(dySaveT);
  dySaveT = setTimeout(dyFlush, 500);
});
document.addEventListener('focusout', function (e) { if (e.target.dataset && e.target.dataset.dy) dyFlush(); });
document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.dy === 'main') e.target.blur(); });
window.addEventListener('pagehide', dyFlush);

// ---------- what the app already knows about a day (nothing to type) ----------
function dyFacts(k) {
  const from = keyToMs(k), to = addDays(from, 1);
  const out = [];
  const done = completedItems().filter(function (x) { return x.at >= from && x.at < to && !x.t.example; });
  if (done.length) out.push(done.length === 1 ? 'Finished "' + shortTitle(done[0].t.title) + '"' : done.length + ' tasks finished');
  const habits = liveHabits().filter(function (h) { return !h.example && isOn(h, k); });
  if (habits.length) out.push(habits.length === 1 ? habits[0].name + ' ticked' : habits.length + ' habits ticked');
  if (liveRanges().some(function (r) { return r.end > from && r.start < to; })) {
    const d = buildDays(from, to)[0];
    if (d && d.mins.productive >= 15) out.push(fmtMins(d.mins.productive) + ' productive');
    if (d && d.mins.workout >= 5) out.push(fmtMins(d.mins.workout) + ' workout');
    const night = buildNights().find(function (n) { return n.key === k; });
    if (night) out.push('slept ' + fmtMins(night.asleep));
  }
  if (healthSteps[k]) out.push(healthSteps[k].toLocaleString() + ' steps');          // health.js
  return out;
}

// ---------- the editor (same one on the page and in the day sheet) ----------
function dayEditorHTML(k) {
  const e = dayEntry(k) || {};
  const did = e.did || [];
  const open = dyFilled(e);
  let h = '<div class="dy-ed" data-day="' + k + '"><div class="dy-moods" role="group" aria-label="How was the day?">' + MOODS.map(function (m, i) {
    const on = e.mood === i + 1;
    return '<button class="dy-mood' + (on ? ' on' : '') + '" style="--mc:var(--mood' + (i + 1) + ')" data-action="dymood" data-m="' + (i + 1) + '" aria-pressed="' + on + '"><span>' + m + '</span><small>' + DAY_MOOD_NAMES[i] + '</small></button>';
  }).join('') + '</div>';
  if (!open) return h + '<p class="small dy-hint">Tap one. That\'s enough for a day.</p></div>';
  const maybe = dayGuesses(k);                       // autohabits.js: what ColorTracker already knows
  h += '<div class="dy-acts" role="group" aria-label="What did you do?">' + liveDayActs().map(function (a) {
    const on = did.indexOf(a.id) !== -1;
    return '<button class="dy-act' + (on ? ' on' : maybe[a.id] ? ' maybe' : '') + '" data-action="dyact" data-id="' + a.id + '" aria-pressed="' + on + '"' + (!on && maybe[a.id] ? ' title="It\'s in ColorTracker that day"' : '') + '><span>' + esc(a.icon) + '</span>' + esc(a.name) + '</button>';
  }).join('') + '<button class="dy-act dy-actedit" data-action="dyacts">Edit</button></div>';
  if (typeof libDayHTML === 'function') h += libDayHTML(k, did);
  h += '<input class="text-input dy-main" data-dy="main" maxlength="140" value="' + esc(e.main || '') + '" placeholder="Main thing you did, e.g. played badminton" aria-label="The main thing you did" enterkeyhint="done">';
  if (dyMoreFor === k || (e.note || '').trim()) {
    h += '<textarea class="text-input dy-note" data-dy="note" placeholder="Write more. This is the same page as your Journal." aria-label="More about the day">' + esc(e.note || '') + '</textarea>';
  } else h += '<button class="linkbtn dy-more" data-action="dymore">Write more</button>';
  const facts = dyFacts(k);
  if (facts.length) h += '<p class="small dy-facts">Also that day: ' + facts.map(esc).join(' · ') + '</p>';
  return h + '</div>';
}
// Redraw after a tap, wherever the editor is showing.
function dyRefresh() {
  if (sheetCtx && sheetCtx.type === 'day') refreshSheet(daySheetHTML(sheetCtx.day));
  renderDays(true);
}
function dyDayOf(el) { return el.closest('.dy-ed').dataset.day; }
actions.dymood = function (el) {
  const k = dyDayOf(el), m = Number(el.dataset.m);
  dyFlush();
  const e = dayEntry(k) || {};
  setDay(k, { mood: e.mood === m ? null : m });      // tap the same one again = clear it
  sound('soft');
  dyRefresh();
};
actions.dyact = function (el) {
  const k = dyDayOf(el), id = el.dataset.id;
  dyFlush();
  const did = ((dayEntry(k) || {}).did || []).slice();
  const i = did.indexOf(id);
  if (i === -1) did.push(id); else did.splice(i, 1);
  setDay(k, { did: did });
  dyRefresh();
};
actions.dymore = function (el) {
  dyMoreFor = dyDayOf(el);
  dyFlush();
  dyRefresh();
  const box = document.querySelector((sheetCtx && sheetCtx.type === 'day' ? '#sheet' : '#daysWrap') + ' .dy-note');
  if (box) box.focus();
};

// ---------- the page ----------
function dyStripHTML() {
  const sel = dySelDay();
  let html = '<div class="dy-strip">';
  let filled = 0;
  for (let i = 6; i >= 0; i--) {
    const d = daysAgo(i), k = dayKey(d);
    const e = dayEntry(k) || {};
    if (dyFilled(e)) filled++;
    html += '<button class="dy-d' + (e.mood ? ' m' + e.mood : dyFilled(e) ? ' some' : '') + (k === sel ? ' sel' : '') + '" data-action="dysel" data-day="' + k + '" aria-pressed="' + (k === sel) + '" aria-label="' +
      esc(ctDate(d) + (e.mood ? ', ' + DAY_MOOD_NAMES[e.mood - 1] : ', not filled in')) + '"><small>' + (i === 0 ? 'Today' : d.toLocaleDateString([], { weekday: 'short' })) + '</small><b>' + d.getDate() + '</b></button>';
  }
  return html + '</div>' + (filled ? '<p class="small dy-count">' + filled + ' of the last 7 days filled in</p>' : '');
}
function dyHomeHTML() {
  const k = dySelDay();
  const today = k === dayKey();
  return '<div class="card dy-card">' +
      '<button class="dy-head" data-action="dyyear"><h2>Two-tap day</h2><span>' + new Date().getFullYear() + ' ' + CHEVRON_SVG + '</span></button>' +
      dyStripHTML() +
      '<h3 class="dy-q">' + (today ? 'How is today?' : 'How was ' + esc(ctDate(keyToMs(k))) + '?') + '</h3>' +
      dayEditorHTML(k) + '</div>';
}
function renderDays(force) {
  const w = $('daysWrap');
  if (!w || (typeof view !== 'undefined' && view !== 'days' && !force)) return;
  // a sync finishing in the background must not take the keyboard away mid-word
  if (!force && w.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const pages = [['home', 'Days']];
  if (typeof libraryHTML === 'function') pages.push(['library', 'Library']);
  const seg = pages.length > 1 ? '<div class="seg dy-pages" role="group" aria-label="Days or Library">' + pages.map(function (p) {
    const on = p[0] === dyPage || (p[0] === 'home' && dyPage === 'year');
    return '<button class="' + (on ? 'on' : '') + '" data-action="dypage" data-p="' + p[0] + '" aria-pressed="' + on + '">' + p[1] + '</button>';
  }).join('') + '</div>' : '';
  const hasYear = typeof yearGridHTML === 'function';
  let body;
  if (dyPage === 'library' && typeof libraryHTML === 'function') body = libraryHTML();
  else if (dyPage === 'year' && hasYear && !dyWide()) body = yearGridHTML(true);
  else {
    const mem = typeof memoryCardHTML === 'function' ? memoryCardHTML() : '';
    // phone: day, then memories. Wide screen: day on the left; the year and memories on the right.
    body = '<div class="dy-cols"><div class="dy-left">' + dyHomeHTML() + '</div><div class="dy-right">' + (hasYear && dyWide() ? yearGridHTML(false) : '') + mem + '</div></div>';
  }
  w.innerHTML = seg + body;
}
let dyWasWide = dyWide();
window.addEventListener('resize', function () { if (dyWide() !== dyWasWide) { dyWasWide = dyWide(); renderDays(); } });

function dyGo(page) { dyFlush(); dyPage = page; renderDays(true); $('main').scrollTop = 0; }
actions.dypage = function (el) { dyGo(el.dataset.p); };
actions.dyyear = function () { if (typeof yearGridHTML === 'function' && !dyWide()) dyGo('year'); };
actions.dysel = function (el) { dyFlush(); dySel = el.dataset.day === dayKey() ? null : el.dataset.day; dyMoreFor = null; renderDays(true); };

// ---------- one day, as a sheet (opened from the year grid or a memory) ----------
function daySheetHTML(k) {
  const y = keyToMs(k);
  return '<div class="tsh-bar"><h3>' + esc(new Date(y).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: new Date(y).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })) + '</h3>' +
    '<button class="btn small primary" data-action="close">Done</button></div>' + dayEditorHTML(k);
}
function openDaySheet(k) {
  if (k > dayKey()) return;
  dyFlush();
  openSheet({ type: 'day', day: k, onClose: function () { dyFlush(); renderDays(true); } }, daySheetHTML(k));
}
actions.dyopen = function (el) { if (typeof tipHide === 'function') tipHide(); openDaySheet(el.dataset.day); };

// ---------- edit the activities ----------
function dayActsHTML() {
  return '<div class="tsh-bar"><h3>What you can tap</h3><button class="btn small primary" data-action="dyactsdone">Done</button></div>' +
    '<p class="small">Rename one, change its emoji, or add your own. Days you already filled in keep theirs.</p>' +
    '<ul class="dy-actlist">' + liveDayActs().map(function (a) {
      return '<li><input class="text-input dy-ai" data-acticon="' + a.id + '" value="' + esc(a.icon) + '" maxlength="8" aria-label="Emoji for ' + esc(a.name) + '">' +
        '<input class="text-input" data-actname="' + a.id + '" value="' + esc(a.name) + '" maxlength="24" aria-label="Name">' +
        '<button class="icon-btn sm danger" data-action="dyactdel" data-id="' + a.id + '" aria-label="Remove ' + esc(a.name) + '">×</button></li>';
    }).join('') + '</ul>' +
    '<form id="dyActForm" class="dy-actadd" autocomplete="off"><input class="text-input dy-ai" id="dyActIcon" maxlength="8" placeholder="🙂" aria-label="Emoji for the new activity">' +
    '<input class="text-input" id="dyActName" maxlength="24" placeholder="Add your own, e.g. Piano" aria-label="New activity"><button class="btn primary" type="submit">Add</button></form>';
}
actions.dyacts = function (el) {
  const back = sheetCtx && sheetCtx.type === 'day' ? sheetCtx.day : null;
  dyFlush();
  openSheet({ type: 'dayacts', back: back, onClose: function () { renderDays(true); } }, dayActsHTML());
};
actions.dyactsdone = function () { const back = sheetCtx.back; if (back) openDaySheet(back); else closeSheet(); };
actions.dyactdel = function (el) {
  const a = findDayAct(el.dataset.id);
  if (!a) return;
  snapshot('Removed ' + a.name);
  a.deleted = true; a.updatedAt = now();
  save();
  refreshSheet(dayActsHTML());
  toast(a.name + ' removed', { undo: true });
};
$('sheet').addEventListener('change', function (e) {
  const id = e.target.dataset.acticon || e.target.dataset.actname;
  const a = id ? findDayAct(id) : null;
  if (!a) return;
  const v = e.target.value.trim();
  if (!v) { e.target.value = e.target.dataset.acticon ? a.icon : a.name; return; }
  if (e.target.dataset.acticon) a.icon = v; else a.name = v;
  a.updatedAt = now();
  save();
});
$('sheet').addEventListener('submit', function (e) {
  if (e.target.id !== 'dyActForm') return;
  e.preventDefault();
  const name = $('dyActName').value.trim();
  if (!name) { $('dyActName').focus(); return; }
  const last = liveDayActs().pop();
  state.dayActs.push({ id: uid(), name: name, icon: $('dyActIcon').value.trim() || '✨', order: last ? (last.order || 0) + 1 : 0, updatedAt: now(), deleted: false });
  save();
  refreshSheet(dayActsHTML());
  $('dyActName').focus();
});
