/* =========================================================
   Sleep, workouts and steps from a watch (Android app only).
   - Samsung Health puts them into Health Connect; the app reads them
     (Health.kt) and sends { ok, sleep: [[id, start, end]],
     work: [[id, start, end, type, title]], steps: { day: n } }.
   - Each sleep or workout is painted once into EMPTY ColorTracker time.
     state.ui.hcDone remembers which ones were handled, so a block you
     delete stays deleted.
   - A workout goes to the activity with the same name (Badminton → your
     "Badminton"), or else to your first Workout activity, with the kind
     of workout as the block's note.
   - Steps are only shown in Days ("Also that day"), never saved.
   ========================================================= */

let healthSteps = {};             // dayKey → steps
const WORKOUT_WORDS = { strength_training: 'Gym', weightlifting: 'Gym', calisthenics: 'Exercise', other_workout: 'Workout', high_intensity_interval_training: 'HIIT', running_treadmill: 'Running', biking: 'Cycling',
  biking_stationary: 'Cycling', swimming_pool: 'Swimming', swimming_open_water: 'Swimming', football_american: 'Football', soccer: 'Football', table_tennis: 'Table tennis' };

function workoutName(type, title) {
  if (title && title.length <= 40) return title;
  if (WORKOUT_WORDS[type]) return WORKOUT_WORDS[type];
  const t = (type || 'workout').replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function workoutCat(type, title) {
  const names = [WORKOUT_WORDS[type] || '', (type || '').replace(/_/g, ' '), title || ''].map(function (x) { return x.toLowerCase(); }).filter(Boolean);
  const live = liveCats().filter(function (c) { return !c.oneoff && !c.sleep; });
  const same = live.find(function (c) { const n = c.name.toLowerCase(); return names.some(function (x) { return n === x || x.indexOf(n) !== -1 && n.length >= 3; }); });
  return same || live.find(function (c) { return catKind(c.id) === 'workout'; }) || null;
}
// Two apps can report the same workout: keep the first, and only the part of the next one that sticks out.
function noOverlaps(pieces) {
  let to = 0;
  return pieces.sort(function (a, b) { return a.start - b.start; }).map(function (p) {
    const q = Object.assign({}, p, { start: Math.max(p.start, to) });
    to = Math.max(to, p.end);
    return q;
  }).filter(function (p) { return p.end - p.start >= 2 * MIN; });
}
function healthNews(d) {
  if (!d.ok) { state.ui.hcOn = false; save(); refreshAppSetup(); return; }
  const first = !state.ui.hcOn;
  state.ui.hcOn = true;
  healthSteps = d.steps || {};
  const done = state.ui.hcDone || (state.ui.hcDone = {});
  const old = now() - 40 * DAY;
  for (const k in done) if (done[k] < old) delete done[k];
  const pieces = [];
  let nights = 0, workouts = 0;
  function whole(t) { return Math.round(t / MIN) * MIN; }
  (d.sleep || []).forEach(function (x) {
    if (done[x[0]]) return;
    done[x[0]] = x[2];
    nights++;
    pieces.push({ start: whole(x[1]), end: whole(x[2]), cat: sleepCatId() });
  });
  (d.work || []).forEach(function (x) {
    if (done[x[0]]) return;
    done[x[0]] = x[2];
    const c = workoutCat(x[3], x[4]);
    if (!c) return;
    workouts++;
    const name = workoutName(x[3], x[4]);
    pieces.push({ start: whole(x[1]), end: whole(x[2]), cat: c.id, note: name.toLowerCase() === c.name.toLowerCase() ? '' : name });
  });
  const ms = pieces.length ? bulkPaint(noOverlaps(pieces), 'Added from your watch') : 0;
  save();
  if (ms) {
    const what = [nights ? (nights === 1 ? 'last night\'s sleep' : nights + ' nights of sleep') : '', workouts ? (workouts === 1 ? 'a workout' : workouts + ' workouts') : ''].filter(Boolean).join(' and ');
    toast('From your watch: ' + what + ' added', { undo: true });
    if (view === 'colortracker' && !ctDrag) renderColor();
  } else if (first) toast('Connected. Sleep and workouts will show up in ColorTracker.');
  if (view === 'days' && !sheetOpen()) { dyFlush(); renderDays(true); }
  refreshAppSetup();
}
function healthAsk() { if (appHas('health') && state.ui.hcOn) APP.health(14); }
actions.hcconnect = function () { APP.askHealth(); };
