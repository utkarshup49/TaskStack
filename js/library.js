/* =========================================================
   Library (v0.21): films, shows, books and games in one list.
   Three shelves: Now, Next, Done. The second page of the Days section.
   Each item remembers the dates you watched / read / played it (days[]),
   so it also shows on that day, and picking "Watched" on a day
   lets you name what it was.
   state.library = { id, title, kind, status 'next'|'now'|'done',
     rating 0-5, note, days ["YYYY-MM-DD"], createdAt, updatedAt } (synced)
   ========================================================= */

const LIB_KINDS = [
  { id: 'movie', name: 'Movie', many: 'Movies', icon: '🎬', verb: 'Watched', group: 'watch' },
  { id: 'show', name: 'Show', many: 'Shows', icon: '📺', verb: 'Watched', group: 'watch' },
  { id: 'book', name: 'Book', many: 'Books', icon: '📖', verb: 'Read', group: 'book' },
  { id: 'game', name: 'Game', many: 'Games', icon: '🎮', verb: 'Played', group: 'game' }
];
const LIB_SHELVES = [['now', 'Now'], ['next', 'Next'], ['done', 'Done']];
let libFilter = null;       // a kind id, or null = everything
let libDraft = null;        // the item in the sheet
let libAllDone = false;     // show the whole Done shelf

function libKind(id) { return LIB_KINDS.find(function (k) { return k.id === id; }) || LIB_KINDS[0]; }
function liveLibrary() { return (state.library || []).filter(function (x) { return !x.deleted; }); }
function findLib(id) { return (state.library || []).find(function (x) { return x.id === id && !x.deleted; }); }
function libOnDay(k) { return liveLibrary().filter(function (x) { return x.days.indexOf(k) !== -1; }); }
function libLast(x) { return x.days.length ? x.days.slice().sort().pop() : ''; }

// ---------- the page ----------
function libRowHTML(x) {
  const k = libKind(x.kind), last = libLast(x), today = dayKey();
  const meta = [k.name];
  if (x.rating) meta.push('★'.repeat(x.rating));
  if (last) meta.push(last === today ? 'today' : shortDate(keyToMs(last)));
  if (x.status === 'now' && x.days.length > 1) meta.push(x.days.length + ' days');
  const btn = x.status === 'next' ? '<button class="btn small" data-action="libstart" data-id="' + x.id + '">Start</button>'
    : x.status === 'now' ? '<button class="btn small' + (last === today ? ' lib-on' : '') + '" data-action="libtoday" data-id="' + x.id + '" aria-pressed="' + (last === today) + '">' + (last === today ? '✓ Today' : '+ Today') + '</button>' : '';
  return '<li><button class="lib-open" data-action="libopen" data-id="' + x.id + '"><span class="lib-ic">' + k.icon + '</span><span class="lib-t"><b>' + esc(x.title) + '</b><small>' + esc(meta.join(' · ')) + '</small></span></button>' + btn + '</li>';
}
function libraryHTML() {
  const all = liveLibrary();
  const list = all.filter(function (x) { return !libFilter || x.kind === libFilter; });
  let h = '<div class="lib-page"><form id="libForm" class="add composer" autocomplete="off"><div class="add-row"><input id="libInput" maxlength="120" placeholder="' + (libFilter ? 'Add a ' + libKind(libFilter).name.toLowerCase() : 'Add a movie, show, book or game') + '" aria-label="Add to your library" enterkeyhint="done">' +
    '<button class="btn primary" type="submit">Add</button></div></form>' +
    '<div class="pickrow lib-filter" role="group" aria-label="Show"><button class="pick' + (!libFilter ? ' on' : '') + '" data-action="libfilter" data-k="" aria-pressed="' + !libFilter + '">All</button>' + LIB_KINDS.map(function (k) {
      return '<button class="pick' + (libFilter === k.id ? ' on' : '') + '" data-action="libfilter" data-k="' + k.id + '" aria-pressed="' + (libFilter === k.id) + '">' + k.icon + ' ' + k.many + '</button>';
    }).join('') + '</div>';
  if (!list.length) return h + '<div class="card lib-empty"><h3>Nothing here yet</h3><p class="small">Add something you want to watch, read or play. When you finish it, give it stars. It also shows on the day you did it.</p></div></div>';
  h += '<div class="lib-shelves">';
  LIB_SHELVES.forEach(function (s) {
    let items = list.filter(function (x) { return x.status === s[0]; });
    if (!items.length) return;
    items.sort(s[0] === 'next' ? function (a, b) { return b.createdAt - a.createdAt; } : function (a, b) { return libLast(a) < libLast(b) ? 1 : libLast(a) > libLast(b) ? -1 : b.updatedAt - a.updatedAt; });
    const more = s[0] === 'done' && !libAllDone && items.length > 12 ? items.length - 12 : 0;
    h += '<section class="card lib-shelf"><h3>' + s[1] + ' <small>' + items.length + '</small></h3><ul>' + (more ? items.slice(0, 12) : items).map(libRowHTML).join('') + '</ul>' +
      (more ? '<button class="linkbtn" data-action="liball">Show ' + more + ' more</button>' : '') + '</section>';
  });
  return h + '</div></div>';
}
document.addEventListener('submit', function (e) {
  if (e.target.id !== 'libForm') return;
  e.preventDefault();
  const title = $('libInput').value.trim();
  if (!title) { $('libInput').focus(); return; }
  openLibSheet({ title: title, kind: libFilter || 'movie', status: 'next' });       // one look to check the kind, then Save
});
actions.libfilter = function (el) { libFilter = el.dataset.k || null; libAllDone = false; renderDays(true); };
actions.liball = function () { libAllDone = true; renderDays(true); };
actions.libopen = function (el) { const x = findLib(el.dataset.id); if (x) openLibSheet(x); };
actions.libstart = function (el) {
  const x = findLib(el.dataset.id);
  if (!x) return;
  snapshot('Started ' + x.title);
  x.status = 'now'; x.updatedAt = now();
  save(); renderDays(true);
  toast('Moved to Now', { undo: true });
};
actions.libtoday = function (el) {
  const x = findLib(el.dataset.id), k = dayKey();
  if (!x) return;
  const i = x.days.indexOf(k);
  if (i === -1) { x.days.push(k); libTickAct(x.kind, k); } else x.days.splice(i, 1);
  x.updatedAt = now();
  save(); renderDays(true);
};
// Naming a film also ticks "Watched" on that day.
function libTickAct(kind, day) {
  const group = libKind(kind).group;
  const a = liveDayActs().find(function (x) { return x.lib === group; });
  if (!a) return;
  const did = ((dayEntry(day) || {}).did || []).slice();
  if (did.indexOf(a.id) === -1) { did.push(a.id); setDay(day, { did: did }); }
}

// ---------- on a day ----------
function libDayHTML(k, did) {
  const items = libOnDay(k);
  const groups = did.map(findDayAct).filter(function (a) { return a && a.lib; }).map(function (a) { return a.lib; });
  if (!items.length && !groups.length) return '';
  const ask = { watch: 'What did you watch?', book: 'What did you read?', game: 'What did you play?' };
  return '<div class="lib-day">' + items.map(function (x) {
    return '<button class="lib-chip" data-action="libopen" data-id="' + x.id + '">' + libKind(x.kind).icon + ' ' + esc(x.title) + (x.rating ? ' <small>' + '★'.repeat(x.rating) + '</small>' : '') + '</button>';
  }).join('') + ['watch', 'book', 'game'].filter(function (g) { return groups.indexOf(g) !== -1; }).map(function (g) {
    const has = items.some(function (x) { return libKind(x.kind).group === g; });
    return '<button class="lib-chip add" data-action="libadd" data-g="' + g + '">+ ' + (has ? 'Another' : ask[g]) + '</button>';
  }).join('') + '</div>';
}
actions.libadd = function (el) {
  const day = el.closest('.dy-ed').dataset.day;
  const kind = LIB_KINDS.find(function (k) { return k.group === el.dataset.g; }).id;
  openLibSheet({ title: '', kind: kind, status: kind === 'movie' ? 'done' : 'now', days: [day] }, day);
};

// ---------- the item sheet ----------
function openLibSheet(x, forDay) {
  dyFlush();
  const back = sheetCtx && sheetCtx.type === 'day' ? sheetCtx.day : null;      // return to the day sheet afterwards
  libDraft = { id: x.id || null, title: x.title, kind: x.kind, status: x.status, rating: x.rating || 0, note: x.note || '', days: (x.days || []).slice(), forDay: forDay || null };
  openSheet({ type: 'lib', back: back }, libSheetHTML());
  if (!x.title) setTimeout(function () { if ($('libTitle')) $('libTitle').focus(); }, 340);
}
function libSheetHTML() {
  const d = libDraft, k = libKind(d.kind);
  const group = k.group;
  // adding on a day: offer what's already on your Now / Next shelves, so it's one tap
  const picks = d.forDay && !d.id ? liveLibrary().filter(function (x) { return x.status !== 'done' && libKind(x.kind).group === group && x.days.indexOf(d.forDay) === -1; }).slice(0, 8) : [];
  return '<div class="tsh-bar"><h3>' + (d.id ? k.name : 'Add to your library') + '</h3><button class="btn small primary" data-action="libsave">' + (d.id ? 'Save' : 'Add') + '</button></div>' +
    (picks.length ? '<p class="label">From your list</p><div class="pickrow wrap">' + picks.map(function (x) { return '<button class="pick" data-action="libpick" data-id="' + x.id + '">' + libKind(x.kind).icon + ' ' + esc(x.title) + '</button>'; }).join('') + '</div>' : '') +
    '<input class="text-input" id="libTitle" maxlength="120" value="' + esc(d.title) + '" placeholder="Name" aria-label="Name" enterkeyhint="done">' +
    '<div class="pickrow wrap" role="group" aria-label="Kind">' + LIB_KINDS.map(function (x) { return '<button class="pick' + (x.id === d.kind ? ' on' : '') + '" data-action="libset" data-f="kind" data-v="' + x.id + '" aria-pressed="' + (x.id === d.kind) + '">' + x.icon + ' ' + x.name + '</button>'; }).join('') + '</div>' +
    '<div class="seg" role="group" aria-label="Shelf">' + [['next', 'Next'], ['now', 'Now'], ['done', 'Done']].map(function (s) { return '<button class="' + (d.status === s[0] ? 'on' : '') + '" data-action="libset" data-f="status" data-v="' + s[0] + '" aria-pressed="' + (d.status === s[0]) + '">' + s[1] + '</button>'; }).join('') + '</div>' +
    (d.status === 'next' ? '' :
      '<div class="lib-stars" role="group" aria-label="Stars">' + [1, 2, 3, 4, 5].map(function (n) { return '<button class="' + (n <= d.rating ? 'on' : '') + '" data-action="libset" data-f="rating" data-v="' + n + '" aria-label="' + n + (n === 1 ? ' star' : ' stars') + '" aria-pressed="' + (n <= d.rating) + '">★</button>'; }).join('') + '</div>' +
      '<p class="label">' + k.verb + ' on</p><div class="lib-day">' + d.days.slice().sort().map(function (day) {
        return '<span class="lib-chip">' + (day === dayKey() ? 'Today' : esc(ctDate(keyToMs(day)))) + '<button data-action="libdaydel" data-day="' + day + '" aria-label="Remove this date">×</button></span>';
      }).join('') + (d.days.indexOf(dayKey()) === -1 ? '<button class="lib-chip add" data-action="libdayadd">+ Today</button>' : '') +
      '<label class="lib-chip add">+ Other date<input type="date" id="libDate" max="' + dayKey() + '" aria-label="Another date"></label></div>' +
      '<textarea class="text-input" id="libNote" placeholder="What did you think? (optional)" aria-label="What did you think?">' + esc(d.note) + '</textarea>') +
    (d.id ? '<div class="row"><button class="btn danger" data-action="libdel">Delete</button></div>' : '');
}
function libKeepTyped() { if ($('libTitle')) libDraft.title = $('libTitle').value; if ($('libNote')) libDraft.note = $('libNote').value; }
function libRedraw() { libKeepTyped(); refreshSheet(libSheetHTML()); }
actions.libset = function (el) {
  const f = el.dataset.f;
  libKeepTyped();
  if (f === 'kind' && libDraft.forDay && !libDraft.id) libDraft.status = el.dataset.v === 'movie' ? 'done' : 'now';     // a film is over in one go
  if (f === 'rating') { const n = Number(el.dataset.v); libDraft.rating = libDraft.rating === n ? 0 : n; } else libDraft[f] = el.dataset.v;
  // finishing something with no date yet = you finished it today
  if (f === 'status' && libDraft.status === 'done' && !libDraft.days.length) libDraft.days.push(dayKey());
  refreshSheet(libSheetHTML());
};
actions.libdaydel = function (el) { libDraft.days = libDraft.days.filter(function (k) { return k !== el.dataset.day; }); libRedraw(); };
actions.libdayadd = function () { libDraft.days.push(dayKey()); libRedraw(); };
$('sheet').addEventListener('change', function (e) {
  if (e.target.id !== 'libDate' || !e.target.value) return;
  const k = e.target.value;
  if (k <= dayKey() && libDraft.days.indexOf(k) === -1) libDraft.days.push(k);
  libRedraw();
});
$('sheet').addEventListener('keydown', function (e) { if (e.target.id === 'libTitle' && e.key === 'Enter') { e.preventDefault(); actions.libsave(); } });
function libLeave() {
  const back = sheetCtx && sheetCtx.back;
  if (back) openDaySheet(back); else { closeSheet(); renderDays(true); }
}
actions.libpick = function (el) {
  const x = findLib(el.dataset.id), k = libDraft.forDay;
  if (!x) return;
  x.days.push(k);
  if (x.status === 'next') x.status = x.kind === 'movie' ? 'done' : 'now';     // a film is over in one go; the rest take a while
  x.updatedAt = now();
  libTickAct(x.kind, k);
  save();
  toast(x.title + ' added to ' + (k === dayKey() ? 'today' : ctDate(keyToMs(k))));
  libLeave();
};
actions.libsave = function () {
  libKeepTyped();
  const d = libDraft;
  d.title = d.title.trim();
  if (!d.title) { toast('Give it a name first.'); $('libTitle').focus(); return; }
  const days = d.status === 'next' ? [] : d.days;
  snapshot((d.id ? 'Changed ' : 'Added ') + d.title);
  const patch = { title: d.title, kind: d.kind, status: d.status, rating: d.status === 'next' ? 0 : d.rating, note: d.note.trim(), days: days, updatedAt: now() };
  const old = d.id ? findLib(d.id) : null;
  const before = old ? old.days : [];
  if (old) Object.assign(old, patch);
  else state.library.push(Object.assign({ id: uid(), createdAt: now(), deleted: false }, patch));
  days.forEach(function (k) { if (before.indexOf(k) === -1) libTickAct(d.kind, k); });
  save();
  sound('pop');
  libLeave();
};
actions.libdel = function () {
  const x = findLib(libDraft.id);
  if (!x) return;
  snapshot('Deleted ' + x.title);
  x.deleted = true; x.updatedAt = now();
  save();
  libLeave();
  toast('Deleted', { undo: true });
};
