/* =========================================================
   "Your 2026": the year across every section, on one page.
   - Opens from Days (the year page), from search, and from a banner
     between 26 December and 10 January.
   - Only cards with enough to say are shown. Each has a small bar per
     month where that helps, and says what changed, not just a total.
   - Save as image: tap the camera on a card to leave it in or out.
     Cards about mood and journals start left out, because a picture
     gets shared.
   ========================================================= */

let ywYear = 0;
let ywOut = {};                 // card id → true = not in the image

function ywMonths(fn) { const a = []; for (let i = 0; i < 12; i++) a.push(fn ? fn(i) : 0); return a; }
function ywMonthName(m, y) { return new Date(y, m, 1).toLocaleDateString([], { month: 'long' }); }
function ywBest(a) { let b = -1; a.forEach(function (v, i) { if (v > 0 && (b === -1 || v > a[b])) b = i; }); return b; }
function ywPlural(n, one, many) { return n.toLocaleString() + ' ' + (n === 1 ? one : many); }
// The year asked for: in the first days of January that's still last year.
function ywDefault() { const d = new Date(); return d.getMonth() === 0 && d.getDate() <= 10 ? d.getFullYear() - 1 : d.getFullYear(); }

function ywCards(year) { return withCtIndex(function () { return ywCardsNow(year); }); }
function ywCardsNow(year) {
  const from = new Date(year, 0, 1).getTime(), to = new Date(year + 1, 0, 1).getTime();
  const inYear = function (t) { return t >= from && t < to; };
  const isKey = function (k) { return k.slice(0, 5) === year + '-'; };
  const cards = [], active = {};
  function card(id, icon, color, title, big, text, bars, own) { cards.push({ id: id, icon: icon, color: color, title: title, big: big, text: text, bars: bars || null, own: !!own }); }

  // Days
  const days = state.days.filter(function (d) { return !d.deleted && DAY_KEY_RE.test(d.id) && isKey(d.id); });
  const rated = days.filter(function (d) { return d.mood; });
  days.forEach(function (d) { if (dyFilled(d) || (d.note || '').trim()) active[d.id] = true; });
  if (rated.length >= 5) {
    const sums = ywMonths(function () { return [0, 0]; });
    rated.forEach(function (d) { const m = Number(d.id.slice(5, 7)) - 1; sums[m][0] += d.mood; sums[m][1]++; });
    const avg = sums.map(function (s) { return s[1] >= 3 ? s[0] / s[1] : 0; });
    const good = rated.filter(function (d) { return d.mood >= 4; }).length, best = ywBest(avg);
    card('days', '🙂', 'var(--c-days)', 'Good days', good + ' of ' + rated.length, best !== -1 ? ywMonthName(best, year) + ' was your best month.' : 'Rated good or great.', avg.map(function (v) { return Math.max(0, v - 1); }), true);
    // What the good days had in common
    const acts = {};
    rated.forEach(function (d) { (d.did || []).forEach(function (id) { const a = acts[id] = acts[id] || [0, 0]; a[0] += d.mood; a[1]++; }); });
    const all = rated.reduce(function (n, d) { return n + d.mood; }, 0) / rated.length;
    const top = Object.keys(acts).filter(function (id) { return acts[id][1] >= 4 && findDayAct(id); }).sort(function (a, b) { return acts[b][0] / acts[b][1] - acts[a][0] / acts[a][1]; })[0];
    if (top && acts[top][0] / acts[top][1] > all + 0.15) {
      const a = findDayAct(top);
      card('lift', a.icon, 'var(--mood4)', 'Your days were better with', a.name, (acts[top][0] / acts[top][1]).toFixed(1) + ' of 5 on those ' + acts[top][1] + ' days, ' + all.toFixed(1) + ' on a normal one.', null, true);
    }
  }
  // Tasks
  const done = completedItems().filter(function (x) { return inYear(x.at) && !x.t.example; });
  if (done.length >= 5) {
    const m = ywMonths(), perDay = {};
    done.forEach(function (x) { m[new Date(x.at).getMonth()]++; const k = dayKey(x.at); perDay[k] = (perDay[k] || 0) + 1; active[k] = true; });
    const bestDay = Object.keys(perDay).sort(function (a, b) { return perDay[b] - perDay[a]; })[0];
    card('tasks', '✅', 'var(--c-tasks)', 'Tasks finished', done.length.toLocaleString(), 'Most in ' + ywMonthName(ywBest(m), year) + '.' + (perDay[bestDay] > 1 ? ' Best day: ' + ctDate(keyToMs(bestDay)) + ' with ' + perDay[bestDay] + '.' : ''), m);
  }
  // Habits
  let ticks = 0, topHabit = null;
  const hm = ywMonths();
  liveHabits().filter(function (h) { return !h.example; }).forEach(function (h) {
    let n = 0;
    Object.keys(h.done).forEach(function (k) { if (h.done[k].on && isKey(k)) { n++; hm[Number(k.slice(5, 7)) - 1]++; active[k] = true; } });
    ticks += n;
    if (n && (!topHabit || n > topHabit.n)) topHabit = { h: h, n: n };
  });
  if (ticks >= 5) card('habits', '🔁', 'var(--c-habits)', 'Habits ticked', ticks.toLocaleString(), topHabit.h.name + ' the most: ' + ywPlural(topHabit.n, 'day', 'days') + '. Longest run: ' + ywPlural(bestStreak(topHabit.h), 'day', 'days') + '.', hm);
  // Focus
  const ses = liveSessions().filter(function (s) { return isKey(s.day); });
  const fmin = ses.reduce(function (n, s) { return n + s.minutes; }, 0);
  if (fmin >= 50) {
    const m = ywMonths();
    ses.forEach(function (s) { m[Number(s.day.slice(5, 7)) - 1] += s.minutes; active[s.day] = true; });
    card('focus', '⏱️', 'var(--c-focus)', 'Focused for', fmtMins(fmin), ywPlural(ses.length, 'session', 'sessions') + ', most in ' + ywMonthName(ywBest(m), year) + '.', m);
  }
  // ColorTracker
  const mine = liveRanges().filter(function (r) { return r.end > from && r.start < to; });
  if (mine.length >= 10) {
    const R = ctStats(from, Math.min(to, addDays(midnight(now()), 1)));
    const cats = {}, sleepM = ywMonths(function () { return [0, 0]; });
    R.days.forEach(function (d) { if (d.logged) active[d.key] = true; for (const c in d.cats) if (!isSleepCat(c)) cats[c] = (cats[c] || 0) + d.cats[c]; });
    const top = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; });
    if (top.length) card('time', '🎨', 'var(--c-ct)', 'Most of your time', catName(top[0]), fmtMins(cats[top[0]]) + ' in total' + (top[1] ? ', then ' + catName(top[1]) + ' with ' + fmtMins(cats[top[1]]) : '') + '.', ywMonths(function (i) {
      return R.days.reduce(function (n, d) { return n + (new Date(d.start).getMonth() === i ? d.cats[top[0]] || 0 : 0); }, 0);
    }));
    buildNights().forEach(function (n) { if (isKey(n.key)) { const m = Number(n.key.slice(5, 7)) - 1; sleepM[m][0] += n.asleep; sleepM[m][1]++; } });
    const counts = sleepM.filter(function (x) { return x[1] >= 5; });
    if (R.sleep.count >= 5) {
      const first = counts[0], last = counts[counts.length - 1];
      const diff = counts.length > 1 ? last[0] / last[1] - first[0] / first[1] : 0;
      card('sleep', '😴', 'var(--c-matrix)', 'Sleep a night', fmtMins(R.sleep.avg), (Math.abs(diff) >= 10 ? 'Lately ' + fmtMins(Math.abs(diff)) + (diff > 0 ? ' more' : ' less') + ' than when you started. ' : '') + (R.sleep.longest ? 'Longest: ' + fmtMins(R.sleep.longest.asleep) + '.' : ''),
        sleepM.map(function (x) { return x[1] ? x[0] / x[1] : 0; }));
    }
  }
  // Library
  const lib = liveLibrary().filter(function (x) { return x.days.some(isKey) || (x.status === 'done' && inYear(x.updatedAt)); });
  if (lib.length >= 2) {
    const fav = lib.slice().sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); })[0];
    const n = {};
    lib.forEach(function (x) { n[x.kind] = (n[x.kind] || 0) + 1; });
    card('library', '🎬', 'var(--c-cal)', 'From your Library', ywPlural(lib.length, 'title', 'titles'), LIB_KINDS.filter(function (k) { return n[k.id]; }).map(function (k) { return n[k.id] + ' ' + (n[k.id] === 1 ? k.name : k.many).toLowerCase(); }).join(', ') + (fav.rating ? '. Favourite: ' + fav.title : '') + '.');
  }
  // Notes
  const written = state.notes.filter(function (n) { return !n.deleted && n.day && isKey(n.day) && n.text.trim(); }).map(function (n) { return n.text; })
    .concat(days.filter(function (d) { return (d.note || '').trim(); }).map(function (d) { return d.note; }));
  if (written.length >= 5) card('notes', '📔', 'var(--c-notes)', 'You wrote', ywPlural(written.join(' ').split(/\s+/).filter(Boolean).length, 'word', 'words'), 'On ' + ywPlural(written.length, 'page', 'pages') + '.', null, true);
  const n = Object.keys(active).length;
  if (n && cards.length) cards.unshift({ id: 'all', icon: '✨', color: 'var(--accent)', title: 'Your ' + year, big: ywPlural(n, 'day', 'days'), text: 'with something in TaskStack.', bars: ywMonths(function (i) { return Object.keys(active).filter(function (k) { return Number(k.slice(5, 7)) - 1 === i; }).length; }), own: false });
  return cards;
}
// Worth a banner? A quick look only: adding the year up takes a moment, and this runs on every start.
function ywReady(year) {
  const y = year + '-';
  let n = 0;
  if (state.days.filter(function (d) { return d.mood && !d.deleted && d.id.indexOf(y) === 0; }).length >= 5) n++;
  if (liveTasks().filter(function (t) { return t.done && t.doneAt && !t.example && new Date(t.doneAt).getFullYear() === year; }).length >= 5) n++;
  if (state.ranges.filter(function (r) { return !r.deleted && new Date(r.start).getFullYear() === year; }).length >= 20) n++;
  if (liveSessions().filter(function (s) { return s.day.indexOf(y) === 0; }).length >= 5) n++;
  return n >= 2;
}
function ywHTML() {
  const cards = ywCards(ywYear);
  if (!cards.length) return '<h3>Your ' + ywYear + '</h3><p>There\'s not enough in the app for this year yet. A few rated days or finished tasks are enough to start.</p><div class="row"><button class="btn" data-action="close">Close</button></div>';
  return '<div class="tsh-bar"><h3>Your ' + ywYear + '</h3><button class="btn small primary" data-action="close">Close</button></div><div class="yw">' + cards.map(function (c) {
    const max = c.bars ? Math.max.apply(null, c.bars) || 1 : 0;
    return '<div class="yw-c" style="--yc:' + c.color + '"><button class="yw-cam' + (ywOut[c.id] ? '' : ' on') + '" data-action="ywcam" data-id="' + c.id + '" aria-pressed="' + !ywOut[c.id] + '" aria-label="' + esc(c.title) + (ywOut[c.id] ? ': not in the image' : ': in the image') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.4"/></svg></button>' +
      '<span class="yw-t">' + c.icon + ' ' + esc(c.title) + '</span><b>' + esc(c.big) + '</b><p>' + esc(c.text) + '</p>' +
      (c.bars ? '<div class="yw-b" data-scrub="x">' + c.bars.map(function (v, i) { return '<span' + tipAttr(ywMonthName(i, ywYear), ywTip(c, v)) + '><i style="height:' + (v / max * 100).toFixed(1) + '%"></i><small>' + new Date(2026, i, 1).toLocaleDateString([], { month: 'narrow' }) + '</small></span>'; }).join('') + '</div>' : '') + '</div>';
  }).join('') + '</div><p class="small">The camera marks what goes into the image. Personal cards start left out.</p><div class="row"><button class="btn primary" data-action="ywsave">Save as image</button></div>';
}
function ywTip(c, v) {
  if (!v) return 'Nothing';
  if (c.id === 'days') return (v + 1).toFixed(1) + ' of 5';
  if (c.id === 'focus' || c.id === 'time' || c.id === 'sleep') return fmtMins(v) + (c.id === 'sleep' ? ' a night' : '');
  return Math.round(v).toLocaleString() + ({ all: ' days', tasks: ' tasks', habits: ' ticks' }[c.id] || '');
}
function openYearWrap(year) {
  ywYear = year || ywDefault();
  ywOut = {};
  ywCards(ywYear).forEach(function (c) { if (c.own) ywOut[c.id] = true; });
  openSheet({ type: 'yearwrap' }, ywHTML());
}
actions.yearwrap = function (el) { openYearWrap(el && Number(el.dataset.y) || 0); };
actions.ywcam = function (el) { ywOut[el.dataset.id] = !ywOut[el.dataset.id]; refreshSheet(ywHTML()); };
actions.ywsave = function () {
  const cards = ywCards(ywYear).filter(function (c) { return !ywOut[c.id]; });
  if (!cards.length) { toast('Tap the camera on at least one card.'); return; }
  const c = document.createElement('canvas');
  const H = 230, rows = cards.length;
  c.width = 1080; c.height = 250 + rows * H + 90;
  const g = c.getContext('2d');
  const st = getComputedStyle(document.documentElement);
  function css(v) { const m = /var\((--[a-z0-9-]+)\)/.exec(v); return (m ? (m[1] === '--accent' ? getComputedStyle(document.body).getPropertyValue(m[1]) : st.getPropertyValue(m[1])) : v).trim() || '#4f46e5'; }
  function solid(v) { return hexColour(solidColour(css(v))); }
  const disp = '"Bricolage Grotesque", system-ui, sans-serif', body = '"IBM Plex Sans", system-ui, sans-serif';
  g.fillStyle = '#101218'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff'; g.font = '700 104px ' + disp; g.fillText('My ' + ywYear, 64, 160);
  cards.forEach(function (x, i) {
    const y = 220 + i * H, col = solid(x.color);
    g.fillStyle = '#1b1e27'; g.beginPath(); g.roundRect(48, y, 984, H - 24, 34); g.fill();
    g.fillStyle = col; g.fillRect(48, y + 40, 8, H - 104);
    g.fillStyle = 'rgba(255,255,255,0.72)'; g.font = '30px ' + body; g.fillText(x.icon + '  ' + x.title.replace(/^Your \d+$/, 'Days with something in it'), 92, y + 58);
    g.fillStyle = '#fff'; g.font = '700 62px ' + disp; g.fillText(ywFit(g, x.big, x.bars ? 540 : 880), 92, y + 126);
    g.fillStyle = 'rgba(255,255,255,0.72)'; g.font = '26px ' + body; g.fillText(ywFit(g, x.text, x.bars ? 540 : 880), 92, y + 172);
    if (x.bars) {
      const max = Math.max.apply(null, x.bars) || 1;
      x.bars.forEach(function (v, m) { const h = Math.max(6, v / max * 120); g.fillStyle = v ? col : 'rgba(255,255,255,0.12)'; g.beginPath(); g.roundRect(664 + m * 28, y + 160 - h, 20, h, 6); g.fill(); });
    }
  });
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = '28px ' + body; g.fillText('TaskStack', 64, c.height - 44);
  c.toBlob(function (blob) { saveBlob('my-' + ywYear + '.png', blob, 'Image saved. Share it from your downloads.'); });
};
function ywFit(g, text, w) { if (g.measureText(text).width <= w) return text; while (text.length > 4 && g.measureText(text + '…').width > w) text = text.slice(0, -1); return text.trim() + '…'; }
