/* =========================================================
   Days: the year grid (v0.21). One square per day in its mood's colour.
   Phone: months side by side, dates going down. Wide screens: months
   going down, dates across (only CSS changes, see .dy-grid).
   Tap a square to open that day. Tap an activity under the grid to see
   only the days you did it, with how those days felt on average.
   ========================================================= */

let dyYearShown = null;     // the year on screen (null = this year)
let dyHit = null;           // activity id being highlighted

// Days the app knows something about even though you never rated them (a small dot on the square).
function dyKnownDays(year) {
  const known = {};
  const from = new Date(year, 0, 1).getTime(), to = new Date(year + 1, 0, 1).getTime();
  completedItems().forEach(function (x) { if (!x.t.example) known[dayKey(x.at)] = true; });
  liveRanges().forEach(function (r) { if (r.start < to && r.end > from) known[dayKey(r.start)] = true; });
  return known;
}
function dyFirstYear() {
  const years = state.days.filter(function (d) { return !d.deleted && DAY_KEY_RE.test(d.id) && dyFilled(d); }).map(function (d) { return Number(d.id.slice(0, 4)); });
  liveRanges().forEach(function (r) { years.push(new Date(r.start).getFullYear()); });
  return years.length ? Math.min.apply(null, years) : new Date().getFullYear();
}
function yearGridHTML(back) {
  const thisYear = new Date().getFullYear();
  const year = dyYearShown || thisYear;
  const today = dayKey();
  const known = dyKnownDays(year);
  const byDay = {};
  state.days.forEach(function (d) { if (!d.deleted && DAY_KEY_RE.test(d.id) && d.id.slice(0, 4) === String(year)) byDay[d.id] = d; });
  const hover = window.matchMedia && window.matchMedia('(hover: hover)').matches;       // with a mouse, hovering reads a day out
  const counts = [0, 0, 0, 0, 0];
  let cells = '';
  for (let m = 0; m < 12; m++) {
    cells += '<b class="dy-mon" style="--m:' + m + '">' + new Date(year, m, 1).toLocaleDateString([], { month: 'short' }) + '</b>';
    const len = new Date(year, m + 1, 0).getDate();
    for (let d = 1; d <= len; d++) {
      const k = year + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      const pos = 'style="--m:' + m + ';--d:' + d + '"';
      if (k > today) { cells += '<i class="dy-c fut" ' + pos + '></i>'; continue; }
      const e = byDay[k] || {};
      if (e.mood) counts[e.mood - 1]++;
      const did = (e.did || []).map(findDayAct).filter(Boolean).map(function (a) { return a.name; });
      const label = ctDate(new Date(year, m, d).getTime());
      cells += '<button class="dy-c' + (e.mood ? ' m' + e.mood : '') + (!e.mood && (dyFilled(e) || known[k]) ? ' some' : '') + (k === today ? ' today' : '') +
        (dyHit && (e.did || []).indexOf(dyHit) !== -1 ? ' hit' : '') + '" ' + pos + ' data-action="dyopen" data-day="' + k + '" aria-label="' + esc(label + (e.mood ? ', ' + DAY_MOOD_NAMES[e.mood - 1] : '')) + '"' +
        (hover ? tipAttr(label, e.mood ? DAY_MOOD_NAMES[e.mood - 1] : 'Not rated', (e.main || '').trim(), dyGoodLines(e).length ? '🌟 ' + dyGoodLines(e).join(', ') : '', did.join(', ')) : '') + '></button>';
    }
  }
  [1, 5, 10, 15, 20, 25, 31].forEach(function (d) { cells += '<small class="dy-num" style="--d:' + d + '">' + d + '</small>'; });
  const total = sum(counts);
  return '<div class="card dy-year"><div class="dy-yhead">' +
      (back ? '<button class="icon-btn sm" data-action="dypage" data-p="home" aria-label="Back to today">←</button>' : '') +
      '<h2>' + year + '</h2><span class="small">' + (total ? total + (total === 1 ? ' day' : ' days') + ' rated' : 'No days rated yet') + '</span>' +
      '<button class="icon-btn sm" data-action="dyyearstep" data-d="-1" aria-label="Year before"' + (year <= dyFirstYear() ? ' disabled' : '') + '>‹</button>' +
      '<button class="icon-btn sm" data-action="dyyearstep" data-d="1" aria-label="Year after"' + (year >= thisYear ? ' disabled' : '') + '>›</button></div>' +
    '<div class="dy-grid' + (dyHit ? ' lit' : '') + '">' + cells + '</div>' +
    '<ul class="dy-legend">' + MOODS.map(function (m, i) {
      return '<li><i style="background:var(--mood' + (i + 1) + ')"></i>' + DAY_MOOD_NAMES[i] + ' <b>' + counts[i] + '</b></li>';
    }).join('') + '<li><i class="dot"></i>Not rated, but something was logged</li></ul>' +
    '<button class="btn" data-action="yearwrap" data-y="' + year + '">✨ Your ' + year + ', every section</button>' + dyActStatsHTML(byDay) + '</div>';
}
// Each activity: how many days, and the average mood of the rated ones.
function dyActStatsHTML(byDay) {
  const stats = {};
  Object.keys(byDay).forEach(function (k) {
    const e = byDay[k];
    (e.did || []).forEach(function (id) {
      const s = stats[id] = stats[id] || { n: 0, rated: 0, sum: 0 };
      s.n++;
      if (e.mood) { s.rated++; s.sum += e.mood; }
    });
  });
  const ids = Object.keys(stats).filter(findDayAct).sort(function (a, b) { return stats[b].n - stats[a].n; });
  if (dyHit && ids.indexOf(dyHit) === -1) dyHit = null;
  if (!ids.length) return '';
  const hit = dyHit ? stats[dyHit] : null;
  return '<p class="label">See only the days you…</p><div class="dy-acts">' + ids.map(function (id) {
      const a = findDayAct(id);
      return '<button class="dy-act' + (dyHit === id ? ' on' : '') + '" data-action="dyhit" data-id="' + id + '" aria-pressed="' + (dyHit === id) + '"><span>' + esc(a.icon) + '</span>' + esc(a.name) + ' <b>' + stats[id].n + '</b></button>';
    }).join('') + '</div>' +
    (hit ? '<p class="small">' + esc(findDayAct(dyHit).name) + ': ' + hit.n + (hit.n === 1 ? ' day' : ' days') +
      (hit.rated ? ', ' + DAY_MOOD_NAMES[Math.round(hit.sum / hit.rated) - 1].toLowerCase() + ' on average (' + (hit.sum / hit.rated).toFixed(1) + ' of 5).' : '.') + '</p>' : '');
}
actions.dyhit = function (el) { dyHit = dyHit === el.dataset.id ? null : el.dataset.id; renderDays(true); };
actions.dyyearstep = function (el) {
  const y = (dyYearShown || new Date().getFullYear()) + Number(el.dataset.d);
  dyYearShown = y >= new Date().getFullYear() ? null : y;
  renderDays(true);
};
