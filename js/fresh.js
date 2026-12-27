/* =========================================================
   Start fresh: coming back after a while, without the wall of late tasks.
   - Shown when at least 4 tasks are late and you were away 3 days or
     more, or when 8 or more are late.
   - One list. Tap what still matters: that goes to today. Everything
     else moves to Someday (still there, out of the way). Repeating tasks
     just move on to their next date. One Undo brings it all back.
   - More than 5 late tasks are folded into one line on the Tasks page.
   ========================================================= */

const FRESH_AWAY = 3;              // days
let freshPick = {};                // task id → true = still matters

// Remember when the app was last looked at (this device only).
function freshNote() {
  const last = state.ui.lastSeen || 0;
  if (last && now() - last >= FRESH_AWAY * DAY) state.ui.freshDay = dayKey();      // came back today
  if (now() - last > 10 * MIN) { state.ui.lastSeen = now(); save(); }
}
function lateTasks() {
  const today = midnight(now());
  return liveTasks().filter(function (t) {
    const d = taskDate(t);
    return !t.done && !t.someday && !t.seriesId && !t.example && d !== null && midnight(d) < today;     // stacked copies are looked after by repeat.js
  }).sort(function (a, b) { return taskDate(b) - taskDate(a); });
}
function freshOffer() {
  const n = lateTasks().length;
  return n >= 8 || (n >= 4 && state.ui.freshDay === dayKey());
}
function freshHTML() {
  const list = lateTasks();
  const keep = list.filter(function (t) { return freshPick[t.id]; }).length;
  const rest = list.length - keep;
  return '<div class="tsh-bar"><h3>Start fresh</h3><button class="btn small" data-action="close">Later</button></div>' +
    '<p class="small">Tap what still matters. Those go to today. The rest waits in Someday (repeating ones move to their next date). Nothing is deleted.</p>' +
    '<ul class="fr-list">' + list.map(function (t) {
      const on = !!freshPick[t.id], l = listOf(t);
      return '<li><button class="fr-t' + (on ? ' on' : '') + '" style="--lc:' + l.color + '" data-action="frpick" data-id="' + t.id + '" aria-pressed="' + on + '"><i></i><span><b>' + esc(t.title) + '</b><small>' +
        esc(l.name) + (repeatsInPlace(t) ? ' · repeats' : '') + '</small></span><em>' + (on ? 'Today' : '') + '</em></button></li>';
    }).join('') + '</ul>' +
    '<div class="fr-go"><button class="btn primary" data-action="frgo">' + (keep ? 'Keep ' + keep + (rest ? ', set ' + rest + ' aside' : '') : 'Set all ' + rest + ' aside') + '</button></div>';
}
actions.fresh = function () { freshPick = {}; openSheet({ type: 'fresh' }, freshHTML()); };
actions.frpick = function (el) { freshPick[el.dataset.id] = !freshPick[el.dataset.id]; refreshSheet(freshHTML()); };
actions.frgo = function () {
  const today = midnight(now());
  const list = lateTasks();
  snapshot('Fresh start');
  list.forEach(function (t) {
    const time = t.due !== null && t.hasTime ? t.due - midnight(t.due) : 0;
    if (freshPick[t.id]) t.due = today + time;
    else if (repeatsInPlace(t)) t.due = (rpFirstOnOrAfter(t.repeat, today) || today) + time;
    else { t.someday = true; t.due = null; t.hasTime = false; }
    t.updatedAt = now();
  });
  state.ui.freshDay = null;
  save();
  closeSheet();
  renderAll();
  toast('Clean slate. Someday is at the bottom of Tasks.', { undo: true });
};
actions.showlate = function () { state.ui.showLate = !state.ui.showLate; save(); renderTaskList(); };
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { freshNote(); renderPlanBits(); } });
