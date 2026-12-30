/* =========================================================
   Days (v0.21): the two-tap day.
   Tap 1 = how the day was (5 moods, each with its own colour).
   Tap 2 = what you did (Studied, Sport, Watched...).
   Under that, all optional: a heading for the day, a line or two about it,
   and what went good.
   The same page shows in Notes, in the "Days" notebook (id 'journal').
   Write in either place.
   It works on empty days too: no score, no overdue tasks, nothing red.

   Everything is kept in state.days (one entry per date, synced):
     mood 1-5 (the same mood as Wrap up), did [activity ids],
     main (the heading), note (the text: Wrap up writes here too),
     good (what went good, one thing per line).
   state.dayActs = the activities you can tap: { id, name, icon, order, lib }.
     lib = 'watch' | 'book' | 'game': that activity can name a Library item.

   This file: the page, the last-7-days strip, the editor, the day sheet,
   editing activities. dayscal.js = the month calendar of good things,
   dayyear.js = the year grid, memories.js = memories,
   library.js = films, shows, books and games.
   ========================================================= */

const DAY_MOOD_NAMES = ['Awful', 'Bad', 'Okay', 'Good', 'Great'];
const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
let dyPage = 'home';        // 'home' | 'year' | 'cal' | 'library'
let dySel = null;           // the day being filled in on the page (null = today)
let dyPending = null;       // typed but not saved yet: { day, main?, note?, good? }
let dySaveT = 0;

function liveDayActs() { return (state.dayActs || []).filter(function (a) { return !a.deleted; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }); }
function findDayAct(id) { return (state.dayActs || []).find(function (a) { return a.id === id; }); }
function dySelDay() { return dySel || dayKey(); }
function dyFilled(e) { return !!(e && (e.mood || (e.did || []).length || (e.main || '').trim() || (e.note || '').trim() || (e.good || '').trim())); }
function dyWide() { return window.innerWidth >= 1100; }

// ---------- saving what you type ----------
function dyFlush() {
  clearTimeout(dySaveT);
  if (!dyPending) return;
  const p = dyPending;
  dyPending = null;
  const patch = Object.assign({}, p);
  delete patch.day;
  setDay(p.day, patch);
}
document.addEventListener('input', function (e) {
  if (e.target.classList && e.target.classList.contains('growbox')) growBox(e.target);
  const what = e.target.dataset ? e.target.dataset.dy : null;
  if (what !== 'main' && what !== 'note' && what !== 'good') return;
  const day = e.target.closest('.dy-ed').dataset.day;
  if (dyPending && dyPending.day !== day) dyFlush();
  dyPending = dyPending || { day: day };
  dyPending[what] = what === 'main' ? e.target.value.replace(/\s*\n\s*/g, ' ') : e.target.value;      // a heading is one line, also when pasted
  clearTimeout(dySaveT);
  dySaveT = setTimeout(dyFlush, 500);
});
document.addEventListener('focusout', function (e) { if (e.target.dataset && e.target.dataset.dy) dyFlush(); });
// Enter in the heading goes on to the text under it.
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Enter' || e.isComposing || !e.target.dataset || e.target.dataset.dy !== 'main') return;
  e.preventDefault();
  const next = e.target.closest('.dy-ed').querySelector('.dy-note') || $('noteText');
  if (next) next.focus(); else e.target.blur();
});
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') dyFlush(); });
window.addEventListener('pagehide', dyFlush);

// ---------- boxes that grow while you write ----------
// Newer browsers do it in CSS (field-sizing). Older ones get their height set here.
const GROWS_ITSELF = !!(window.CSS && CSS.supports && CSS.supports('field-sizing', 'content'));
function growBox(el) {
  if (GROWS_ITSELF || !el.offsetParent) return;
  const box = el.closest('#sheet') || $('main'), y = box.scrollTop;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 2 + 'px';
  box.scrollTop = y;                                   // measuring must not make the page jump
}
function growAll(root) { root.querySelectorAll('.growbox').forEach(growBox); }

// ---------- what is written on a day (the Notes section reads these too) ----------
function dayWritten(e) { return !!(e && ((e.main || '').trim() || (e.note || '').trim() || (e.good || '').trim())); }
// Everything on it as plain text, for searching and previews.
function dayPlain(k) { const e = dayEntry(k) || {}; return [e.main, e.note, e.good].filter(function (t) { return (t || '').trim(); }).join('\n'); }
// The day as a page to read.
function dayPageHTML(k) {
  const e = dayEntry(k) || {}, good = dyGoodLines(e);
  return ((e.main || '').trim() ? '<h4 class="nh1">' + (e.mood ? MOODS[e.mood - 1] + ' ' : '') + esc(e.main) + '</h4>' : '') + ((e.note || '').trim() ? mdRender(e.note) : '') +
    (good.length ? '<ul class="dy-goodread">' + good.map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ul>' : '');
}
function dyTitleHTML(e) {
  return '<textarea class="growbox dy-title" data-dy="main" rows="1" maxlength="140" placeholder="Give the day a heading" aria-label="Heading for the day (optional)" enterkeyhint="next">' + esc(e.main || '') + '</textarea>';
}
function dyGoodHTML(e) {
  return '<label class="dy-good"><span>🌟 What went good</span><textarea class="growbox" data-dy="good" rows="1" placeholder="One good thing, however small">' + esc(e.good || '') + '</textarea></label>';
}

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
// The part you write: heading, a line or two (or as much as you like), what went good. All optional.
function dyWriteHTML(e) {
  return '<div class="dy-write">' + dyTitleHTML(e) +
    '<textarea class="growbox dy-note" data-dy="note" rows="3" placeholder="A line or two about it" aria-label="About the day">' + esc(e.note || '') + '</textarea></div>' + dyGoodHTML(e);
}
function dayEditorHTML(k) {
  const e = dayEntry(k) || {};
  const did = e.did || [];
  const open = dyFilled(e);
  let h = '<div class="dy-ed" data-day="' + k + '"><div class="dy-moods" role="group" aria-label="How was the day?">' + MOODS.map(function (m, i) {
    const on = e.mood === i + 1;
    return '<button class="dy-mood' + (on ? ' on' : '') + '" style="--mc:var(--mood' + (i + 1) + ')" data-action="dymood" data-m="' + (i + 1) + '" aria-pressed="' + on + '"><span>' + m + '</span><small>' + DAY_MOOD_NAMES[i] + '</small></button>';
  }).join('') + '</div>';
  if (!open) return h + '<p class="small dy-hint">Tap one. That\'s enough for a day.</p>' + dyWriteHTML(e) + '</div>';
  const maybe = dayGuesses(k);                       // autohabits.js: what ColorTracker already knows
  h += '<div class="dy-acts" role="group" aria-label="What did you do?">' + liveDayActs().map(function (a) {
    const on = did.indexOf(a.id) !== -1;
    return '<button class="dy-act' + (on ? ' on' : maybe[a.id] ? ' maybe' : '') + '" data-action="dyact" data-id="' + a.id + '" aria-pressed="' + on + '"' + (!on && maybe[a.id] ? ' title="It\'s in ColorTracker that day"' : '') + '><span>' + esc(a.icon) + '</span>' + esc(a.name) + '</button>';
  }).join('') + '<button class="dy-act dy-actedit" data-action="dyacts">Edit</button></div>';
  if (typeof libDayHTML === 'function') h += libDayHTML(k, did);
  h += dyWriteHTML(e);
  const facts = dyFacts(k);
  if (facts.length) h += '<p class="small dy-facts">Also that day: ' + facts.map(esc).join(' · ') + '</p>';
  return h + '</div>';
}
// Redraw after a tap, wherever the editor is showing.
function dyRefresh() {
  if (sheetCtx && sheetCtx.type === 'day') { refreshSheet(daySheetHTML(sheetCtx.day)); growAll($('sheet')); }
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
      dayEditorHTML(k) +
      '<button class="linkbtn dy-tonotes" data-action="noteopen" data-nb="journal" data-day="' + k + '">Read all your days in Notes</button></div>';
}
function renderDays(force) {
  const w = $('daysWrap');
  if (!w || (typeof view !== 'undefined' && view !== 'days' && !force)) return;
  // a sync finishing in the background must not take the keyboard away mid-word
  if (!force && w.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const pages = [['home', 'Days'], ['cal', 'Calendar']];
  if (typeof libraryHTML === 'function') pages.push(['library', 'Library']);
  const seg = pages.length > 1 ? '<div class="seg dy-pages" role="group" aria-label="Days, Calendar or Library">' + pages.map(function (p) {
    const on = p[0] === dyPage || (p[0] === 'home' && dyPage === 'year');
    return '<button class="' + (on ? 'on' : '') + '" data-action="dypage" data-p="' + p[0] + '" aria-pressed="' + on + '">' + p[1] + '</button>';
  }).join('') + '</div>' : '';
  const hasYear = typeof yearGridHTML === 'function';
  let body;
  if (dyPage === 'library' && typeof libraryHTML === 'function') body = libraryHTML();
  else if (dyPage === 'cal') body = dyCalHTML();
  else if (dyPage === 'year' && hasYear && !dyWide()) body = yearGridHTML(true);
  else {
    const mem = typeof memoryCardHTML === 'function' ? memoryCardHTML() : '';
    // phone: day, then memories. Wide screen: day on the left; the year and memories on the right.
    body = '<div class="dy-cols"><div class="dy-left">' + dyHomeHTML() + '</div><div class="dy-right">' + (hasYear && dyWide() ? yearGridHTML(false) : '') + mem + '</div></div>';
  }
  w.classList.toggle('dy-calpage', dyPage === 'cal');
  w.innerHTML = seg + body;
  growAll(w);
}
let dyWasWide = dyWide();
window.addEventListener('resize', function () { if (dyWide() !== dyWasWide) { dyWasWide = dyWide(); renderDays(); } });

function dyGo(page) { dyFlush(); dyPage = page; renderDays(true); $('main').scrollTop = 0; }
actions.dypage = function (el) { dyGo(el.dataset.p); };
actions.dyyear = function () { if (typeof yearGridHTML === 'function' && !dyWide()) dyGo('year'); };
actions.dysel = function (el) { dyFlush(); dySel = el.dataset.day === dayKey() ? null : el.dataset.day; renderDays(true); };

// ---------- one day, as a sheet (opened from the year grid or a memory) ----------
function daySheetHTML(k) {
  const y = keyToMs(k);
  return '<div class="tsh-bar"><h3>' + esc(new Date(y).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: new Date(y).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })) + '</h3>' +
    '<button class="btn small primary" data-action="close">Done</button></div>' + dayEditorHTML(k);
}
function openDaySheet(k) {
  if (k > dayKey()) return;
  dyFlush();
  openSheet({ type: 'day', day: k, onClose: function () { dyFlush(); renderDays(true); if (view === 'notes') renderNotes(); } }, daySheetHTML(k));
  growAll($('sheet'));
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
