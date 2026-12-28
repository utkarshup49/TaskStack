/* =========================================================
   Days → Calendar: a month of what went good.
   - Every square has its mood's colour. A ★ means you wrote what went
     good that day; on a wide screen the words are in the square itself.
   - Under it, the month's good things as a list, newest first.
   - Tap a square or a line to open that day.
   ========================================================= */

let dyCalMonth = null;       // first day of the month on screen (null = this month)

function dyGoodLines(e) { return ((e && e.good) || '').split('\n').map(function (l) { return l.replace(/^[-*•]\s+/, '').trim(); }).filter(Boolean); }
function dyMoodStyle(e) { return e.mood ? ' style="--mc:var(--mood' + e.mood + ')"' : ''; }
function dyCalHTML() {
  const month = dyCalMonth || monthStart(now());
  const today = dayKey();
  const first = new Date(month);
  const len = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const start = state.settings.calWeekStart === 0 ? 0 : 1;      // Sunday or Monday first: the same choice as the Calendar
  const byDay = {};
  state.days.forEach(function (d) { if (!d.deleted && DAY_KEY_RE.test(d.id)) byDay[d.id] = d; });
  let cells = '', rows = '', things = 0;
  for (let i = 0; i < 7; i++) cells += '<span class="dyc-wd">' + new Date(2026, 1, 1 + start + i).toLocaleDateString([], { weekday: 'short' }) + '</span>';      // 1 Feb 2026 is a Sunday
  for (let i = 0; i < (first.getDay() - start + 7) % 7; i++) cells += '<span></span>';
  for (let n = 1; n <= len; n++) {
    const ms = new Date(first.getFullYear(), first.getMonth(), n).getTime(), k = dayKey(ms);
    if (k > today) { cells += '<span class="dyc fut"><b>' + n + '</b></span>'; continue; }
    const e = byDay[k] || {}, good = dyGoodLines(e), title = (e.main || '').trim();
    cells += '<button class="dyc' + (e.mood ? ' rated' : '') + (k === today ? ' today' : '') + '"' + dyMoodStyle(e) + ' data-action="dyopen" data-day="' + k + '" aria-label="' +
      esc(ctDate(ms) + (e.mood ? ', ' + DAY_MOOD_NAMES[e.mood - 1] : '') + (good.length ? '. Went good: ' + good.join(', ') : '')) + '"><b>' + n + '</b>' + (good.length ? '<i>★</i>' : '') +
      (good.length ? '<span>' + good.map(esc).join('<br>') + '</span>' : title ? '<span class="quiet">' + esc(title) + '</span>' : '') + '</button>';
    if (!good.length) continue;
    things += good.length;
    rows = '<li><button data-action="dyopen" data-day="' + k + '"' + dyMoodStyle(e) + '><span class="dyc-date' + (e.mood ? ' rated' : '') + '"><small>' + new Date(ms).toLocaleDateString([], { weekday: 'short' }) + '</small><b>' + n + '</b></span>' +
      '<span class="dyc-txt">' + (title ? '<b>' + esc(title) + '</b>' : '') + good.map(function (g) { return '<span>' + esc(g) + '</span>'; }).join('') + '</span></button></li>' + rows;
  }
  const isNow = month >= monthStart(now());
  const name = first.toLocaleDateString([], { month: 'long', year: 'numeric' });
  return '<div class="card dyc-card"><div class="dy-yhead"><h2>' + name + '</h2>' +
      (isNow ? '' : '<button class="linkbtn" data-action="dycalnow">This month</button>') +
      '<button class="icon-btn sm" data-action="dycal" data-d="-1" aria-label="Month before">‹</button>' +
      '<button class="icon-btn sm" data-action="dycal" data-d="1" aria-label="Month after"' + (isNow ? ' disabled' : '') + '>›</button></div>' +
    '<div class="dyc-grid">' + cells + '</div></div>' +
    '<div class="card dyc-card"><h3>🌟 What went good' + (things ? ' <span class="small">' + things + ' this month</span>' : '') + '</h3>' + (rows ? '<ul class="dyc-list">' + rows + '</ul>'
      : '<p class="small">Nothing written this month yet. Tap a day and fill in "What went good". Small things count.</p>') + '</div>';
}
actions.dycal = function (el) {
  const m = addMonths(dyCalMonth || monthStart(now()), Number(el.dataset.d));
  dyCalMonth = m >= monthStart(now()) ? null : m;
  renderDays(true);
};
actions.dycalnow = function () { dyCalMonth = null; renderDays(true); };
