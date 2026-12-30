/* =========================================================
   The Android app. This file does nothing on the website.
   - The app (folder android/) shows these same pages and adds an object
     called TaskStackNative (Bridge.kt). IN_APP is true when it's there.
   - Page → app: APP.reminders(...), APP.widget(...), APP.saveFile(...) …
     The page can be newer than the installed app, so anything added later
     must be checked first with appHas('name').
   - App → page: appEvent(name, data), at the bottom.
   - What it covers: Google sign-in through the phone's browser, reminders
     and the focus timer while the app is closed, widgets (and the taps made
     on them), saving files, voice typing, the colours of the phone's bars,
     and the "Set up the app" sheet.
   ========================================================= */

const APP = window.TaskStackNative || null;
const IN_APP = !!APP;
// Where the website's "Download the app" button points ('' = no button). Once there is a GitHub release with the APK:
// https://github.com/utkarshup49/TaskStack/releases/latest/download/TaskStack.apk
const APP_DOWNLOAD = '';
let appInfo = {};            // { app, web, notify, usage, authTab, pin, speech … }
let appReady = false;        // everything has loaded and drawn
let appPushTimer = 0;
const appLast = {};          // what was last sent, so nothing is sent twice

function appHas(name) { return IN_APP && typeof APP[name] === 'function'; }
function readAppInfo() { if (IN_APP) { try { appInfo = JSON.parse(APP.info()); } catch (e) {} } }
readAppInfo();

// ---------- what the app needs to know: reminders, widgets, timer ----------
function appSoon() {                       // called by save(); not while starting, or the check in appRestore() would always say "newer"
  if (!IN_APP || !appReady) return;
  clearTimeout(appPushTimer);
  appPushTimer = setTimeout(appPush, 400);
}
function appPush() {
  if (!IN_APP || !appReady) return;
  clearTimeout(appPushTimer);
  appSend('reminders', appReminders());
  appSend('widget', appWidgetData());
  appSend('timer', appTimerData());
  appKeep();
  if (appHas('now')) appSend('now', appNowData());
  if (appHas('askAt') && appLast.askAt !== state.settings.dayAsk) { appLast.askAt = state.settings.dayAsk; APP.askAt(state.settings.dayAsk); }
  if (appHas('habits')) appSend('habits', appHabitData());
}
function appSend(name, data) {
  const text = JSON.stringify(data);
  if (appLast[name] === text) return;
  appLast[name] = text;
  APP[name](text);
}
function appReminders() {
  const list = comingReminders(60).map(function (r) {
    const t = findTask(r.t);
    return { id: r.id, t: r.t, at: r.at, title: r.title, sub: r.sub, due: t.due };
  });
  if (state.settings.nudges) {             // "Plan your day" at 8 am, "Wrap up" at 9 pm
    for (let i = 0; i < 7; i++) {
      const d = addDays(midnight(now()), i);
      const e = dayEntry(dayKey(d)) || {};
      if (!e.planned) list.push({ id: 'plan-' + dayKey(d), t: '', open: 'plan', at: d + 8 * HOUR, title: 'Plan your day', sub: 'Two minutes: pick today\'s tasks and your top 3.' });
      if (!e.wrapped) list.push({ id: 'wrap-' + dayKey(d), t: '', open: 'wrap', at: d + 21 * HOUR, title: 'Wrap up the day', sub: 'Move what\'s left, and note how today went.' });
    }
  }
  return list.filter(function (r) { return r.at > now(); });
}
function appWidgetData() {
  const today = midnight(now());
  const from = dayKey(Math.min(new Date(new Date().getFullYear(), 0, 1).getTime(), addDays(today, -15)));
  const days = {};
  state.days.forEach(function (d) {
    if (d.deleted || d.id[0] === 'w' || d.id < from) return;
    if (d.mood || (d.did || []).length) days[d.id] = { m: d.mood || 0, d: d.did || [] };
  });
  const heads = stackHeads();
  const tasks = liveTasks().filter(function (t) {
    const d = taskDate(t);
    return !t.done && !t.someday && !stackHidden(t, heads) && (d === null || midnight(d) <= addDays(today, 14));
  }).map(function (t) {
    const d = taskDate(t);
    const time = t.due !== null && t.hasTime ? fmtTime(t.due) + ' · ' : '';
    return { t: t.id, title: t.title, sub: time + listOf(t).name, day: d === null ? '' : dayKey(d), due: t.due, sort: d === null ? addDays(today, 1) - 1 : (t.hasTime ? d : midnight(d) + 20 * HOUR) };
  }).sort(function (a, b) { return a.sort - b.sort; }).slice(0, 80);
  tasks.forEach(function (t) { delete t.sort; });
  return { days: days, acts: liveDayActs().slice(0, 10).map(function (a) { return { id: a.id, i: a.icon, n: a.name }; }), tasks: tasks };
}
// The Habits widget: today and the 14 days before it, so its arrows can go back. (list[].on is for app 1.0, which only knows today.)
function appHabitData() {
  const list = liveHabits().slice(0, 12), today = midnight(now()), done = {};
  for (let i = 0; i <= 14; i++) {
    const k = dayKey(addDays(today, -i));
    done[k] = list.filter(function (h) { return isOn(h, k); }).map(function (h) { return h.id; });
  }
  return { day: dayKey(), list: list.map(function (h) { return { id: h.id, n: h.name, c: h.color, on: isOn(h, dayKey()) }; }), done: done };
}
// The Now widget: up to 12 activities (the ones you use most, in your own order) and what's running.
function appNowData() {
  const live = state.ui.ctLive;
  let cats = liveCats().filter(function (c) { return !c.oneoff; });
  if (cats.length > 12) {
    const from = now() - 30 * DAY, used = {};
    liveRanges().forEach(function (r) { if (r.start > from) used[r.cat] = (used[r.cat] || 0) + r.end - r.start; });
    const top = cats.slice().sort(function (a, b) { return (used[b.id] || 0) - (used[a.id] || 0); }).slice(0, 12);
    cats = cats.filter(function (c) { return top.indexOf(c) !== -1 || (live && live.cat === c.id); });
  }
  return { cat: live && findCat(live.cat) ? live.cat : '', start: live ? live.start : 0, cats: cats.map(function (c) { return { id: c.id, n: c.name, c: c.color }; }) };
}
function appTimerData() {
  const tm = state.timer;
  const focus = tm.mode === 'focus';
  const task = tm.taskId ? findTask(tm.taskId) : null;
  return {
    end: tm.running ? tm.endsAt : 0,
    title: focus ? 'Focusing' : 'On a break',
    sub: focus ? (tm.intent || (task ? task.title : '')) : 'Back to it when this ends',
    done: focus ? 'Focus session done. Time for a break.' : 'Break over. Ready to focus?'
  };
}

// ---------- taps made on a widget or a notification while the page wasn't looking ----------
function appQueue() {
  let list = [];
  try { list = JSON.parse(APP.takeQueue()); } catch (e) {}
  if (!list.length) return;
  list.forEach(function (a) {
    const t = a.t ? findTask(a.t) : null;
    if (a.type === 'done') {
      // Same date as when it was ticked: a repeating task already ticked on another device has moved on.
      if (t && !t.done && !t.deleted && (t.due || null) === (a.due || null)) { remDoneWith(t.id); toggleTask(t.id, false, true); }
    } else if (a.type === 'snooze') {
      if (t && !t.done && a.until > now()) {
        remDoneWith(t.id);
        t.reminders = t.reminders.filter(function (r) { return !(r.type === 'abs' && r.snooze); });
        t.reminders.push({ id: uid(), type: 'abs', at: a.until, snooze: true });
        t.updatedAt = now();
      }
    } else if (a.type === 'live') {
      if (a.cat && findCat(a.cat)) startLive(a.cat, a.when, true); else stopLive(true, a.when);
    } else if (a.type === 'habit') {
      const h = findHabit(a.id);
      if (h && !h.deleted) { h.done[a.day] = { on: !!a.on, at: a.at || now() }; h.updatedAt = now(); }
    } else if (a.type === 'mood') {
      setDay(a.day, { mood: a.m || null });
    } else if (a.type === 'act') {
      const did = ((dayEntry(a.day) || {}).did || []).filter(function (x) { return x !== a.id; });
      if (a.on) did.push(a.id);
      setDay(a.day, { did: did });
    }
  });
  save();
  dyFlush();
  renderAll();
  if (view === 'days') renderDays(true);
}

// ---------- the app was opened by something: icon shortcut, widget, notification, share, sign-in ----------
function appLaunches() {
  let list = [];
  try { list = JSON.parse(APP.takeLaunches()); } catch (e) {}
  list.forEach(function (x) {
    if (x.what === 'auth' || x.what === 'authnative') appGoogleReply(x.extra, x.what === 'authnative');
    else doShortcut(x.what, x.extra);
  });
}

// ---------- Google sign-in ----------
// Two ways to get a key (each one lasts an hour):
// - the quiet way: Google Play services hands one out, nothing shows on screen. It works once the app is registered
//   in the Google Cloud project (android/README.md). It is tried by itself, so it starts working the moment that's done.
// - the browser way: a Google page. Only ever after a tap, never by itself (it flashed up each time the app opened).
// sync.quiet = how the last quiet try went: 'ok' | 'ask' (needs a tap once) | ''. sync.quietBad = when a tap on it failed.
let appQuietMode = '';          // what the quiet way was last asked for: 'silent' | 'tap'
let appRenewAt = 0;
function appSignIn(mode) {
  sync.authMode = mode;
  saveSync();
  if (mode === 'tap' && sync.quiet && now() - (sync.quietBad || 0) > DAY) appQuiet('tap');
  else appBrowserSignIn(mode);
}
function appQuiet(mode) { appQuietMode = mode; APP.googleQuiet(sync.email || '', mode === 'tap'); }
// The key ran out: get a new one without showing anything, or else let the cloud button ask for a tap.
function appRenew() {
  const wait = now() - appRenewAt;
  if (sync.quiet === 'ok' && wait < 5000) return;                     // already asked, the answer is on its way
  if (wait < (sync.quiet === 'ok' ? MIN : AUTO_RENEW_GAP)) { setSyncStatus('reconnect'); return; }
  appRenewAt = now();
  appQuiet('silent');
}
function appQuietReply(p) {
  const error = p.get('error');
  if (!error) {
    sync.quiet = 'ok';
    sync.quietBad = 0;
    appAnswered(p, true);
  } else if (appQuietMode === 'tap') {
    sync.quietBad = now();                       // use the browser for taps, for a day
    saveSync();
    if (error === 'unavailable') appBrowserSignIn('tap'); else setSyncStatus('reconnect');
  } else {
    sync.quiet = error === 'needs_tap' ? 'ask' : '';
    saveSync();
    setSyncStatus('reconnect');
  }
}
function appBrowserSignIn(mode) {
  const nonce = (appInfo.authTab ? 'appt' : 'appc') + uid() + uid();       // index.html looks at the first letters
  sync.asked = appAsked().concat({ n: nonce, at: now() }).slice(-5);
  saveSync();
  appStamp();
  appKeep();                                    // Android may close the app while you're in the browser
  APP.signIn(googleURL(mode, nonce));
}
// Sign-ins started in the last 30 minutes and not answered yet. Only an answer to one of these is accepted.
function appAsked() { return (sync.asked || []).filter(function (x) { return now() - x.at < 30 * MIN; }); }
let appAnswers = 0;             // how many real answers came in
function appGoogleReply(query, native) {
  const p = new URLSearchParams(query);
  if (native) { appQuietReply(p); return; }
  const id = p.get('state');
  if (!id) {
    // "The browser was closed." With many browsers Android says this even when the sign-in worked, just BEFORE it
    // delivers the real answer. So wait a moment, and only believe it if nothing else comes.
    if (!appAsked().length) return;              // already answered
    const before = appAnswers;
    setTimeout(function () { if (appAnswers === before) appAnswered(p, true); }, 2500);
    return;
  }
  if (!appAsked().some(function (x) { return x.n === id; })) {
    if (sync.answered !== id) appUnknownAnswer(p);        // (the same answer twice: fine, ignore it)
    return;
  }
  sync.asked = appAsked().filter(function (x) { return x.n !== id; });
  sync.answered = id;
  appAnswers++;
  appAnswered(p, true);                         // checked just above
}
// An answer we don't remember asking for. Usually ours (Android closed the app meanwhile), but a link in another app
// could also try to slip in ITS account, and your data would go there. So: show whose account it is, and you decide.
let appWaiting = null;
async function appUnknownAnswer(p) {
  const token = p.get('access_token');
  if (!token) return;                                      // just an error for an old request
  let email = '';
  try {
    const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + token } });
    if (r.ok) email = (await r.json()).email || '';
  } catch (e) {}
  if (!email) { toast('Google\'s answer couldn\'t be checked. Tap Sign in again.'); return; }
  if (sync.signedIn && sync.email === email && tokenOk()) return;
  appWaiting = p;
  openSheet({ type: 'appwho' }, '<h3>Sign in as this account?</h3><p><b>' + esc(email) + '</b></p><p class="small">Your tasks and everything else will sync with this account\'s Google Drive. Continue only if it\'s yours.</p>' +
    '<div class="row"><button class="btn primary" data-action="appwhoyes">Yes, that\'s me</button><button class="btn" data-action="close">No</button></div>');
}
actions.appwhoyes = function () {
  const p = appWaiting;
  appWaiting = null;
  closeSheet();
  if (!p) return;
  sync.answered = p.get('state');
  appAnswers++;
  appAnswered(p, true);
};
function appAnswered(p, checked) {
  if (!takeGoogleReply(p, checked)) return;
  showSyncNotice();
  if (sync.signedIn && tokenOk()) syncNow(false);
  else setSyncStatus(sync.signedIn ? 'reconnect' : 'off');
  appStamp();
  appKeep();
  refreshAppSetup();
}

// ---------- saving files (a web view can't download) ----------
function saveBlob(name, blob, message) {
  if (IN_APP) {
    const reader = new FileReader();
    reader.onload = function () {
      const ok = APP.saveFile(name, blob.type || 'application/octet-stream', reader.result.split(',')[1] || '');
      toast(ok ? 'Saved in your Downloads folder: ' + name : 'Could not save the file. Check the free space on your phone.');
    };
    reader.readAsDataURL(blob);
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  if (message) toast(message);
}

// ---------- voice typing: the phone's own, behaving like the browser's ----------
let appSpeech = null;
function AppSpeech() { this.continuous = false; this.interimResults = false; this.lang = 'en-IN'; }
AppSpeech.prototype.start = function () { this.stopped = false; appSpeech = this; APP.listen(this.lang, !!this.interimResults); };
AppSpeech.prototype.stop = function () { this.stopped = true; APP.stopListening(); };
function appSpeechEvent(d) {
  const s = appSpeech;
  if (!s) return;
  if (d.type === 'result') {
    s.heard = !!d.text;
    if (!d.text) return;
    const r = [{ transcript: d.text }];
    r.isFinal = d.final;
    if (s.onresult) s.onresult({ resultIndex: 0, results: [r] });
  } else if (d.type === 'error') {
    s.heard = false;
    if (s.onerror) s.onerror({ error: d.error });
    if (d.error === 'not-allowed' || d.error === 'service-not-allowed') appSpeechEvent({ type: 'end' });
  } else if (d.type === 'end') {
    if (s.continuous && !s.stopped && s.heard) { s.heard = false; APP.listen(s.lang, !!s.interimResults); return; }
    appSpeech = null;
    if (s.onend) s.onend();
  }
}
if (IN_APP && appInfo.speech) { window.SpeechRecognition = AppSpeech; window.webkitSpeechRecognition = AppSpeech; }
else if (IN_APP) { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; }

// ---------- the phone's status bar and navigation bar take the page's colours ----------
let appPixel = null;
function solidColour(css) {                // any CSS colour → [r, g, b]
  if (!appPixel) { const c = document.createElement('canvas'); c.width = c.height = 1; appPixel = c.getContext('2d', { willReadFrequently: true }); }
  appPixel.fillStyle = '#000';
  appPixel.fillStyle = css;
  appPixel.fillRect(0, 0, 1, 1);
  return Array.prototype.slice.call(appPixel.getImageData(0, 0, 1, 1).data, 0, 3);
}
function hexColour(c, shade) { return '#' + c.map(function (v) { return ('0' + Math.round(v * (1 - (shade || 0))).toString(16)).slice(-2); }).join(''); }
function appColours() {
  if (!IN_APP) return;
  const page = solidColour(getComputedStyle(document.body).backgroundColor);
  const nav = document.querySelector('.tabs');
  const phone = nav.getBoundingClientRect().width > window.innerWidth * 0.9;           // bottom bar (not the laptop sidebar)
  const sheet = sheetOpen();
  const bottom = sheet ? solidColour(getComputedStyle($('sheet')).backgroundColor) : phone ? solidColour(getComputedStyle(nav).backgroundColor) : page;
  APP.colours(hexColour(page, sheet ? 0.42 : 0), hexColour(bottom), isDark());
}

// ---------- "Set up the app": everything the phone has to allow, in one place ----------
function appRowHTML(done, title, text, button) {
  return '<div class="rch aps"><span class="aps-i' + (done ? ' ok' : '') + '">' + (done ? '✓' : '') + '</span><div class="rch-t"><b>' + title + '</b><span>' + text + '</span></div>' + (button || '') + '</div>';
}
function appSetupHTML() {
  function btn(action, label, main) { return '<button class="btn small' + (main ? ' primary' : '') + '" data-action="' + action + '">' + label + '</button>'; }
  return '<h3>Set up the app</h3><p class="small">Do these once. You can come back here any time: your picture (top right), then App set-up.</p><div class="aps-list">' +
    appRowHTML(sync.signedIn, 'Google sign-in', sync.signedIn ? 'Signed in' + (sync.email ? ' as ' + esc(sync.email) : '') : 'Brings in everything from the website and keeps both the same.', sync.signedIn ? '' : btn('syncsignin', 'Sign in', true)) +
    appRowHTML(appInfo.notify, 'Notifications', appInfo.notify ? 'Reminders ring even when the app is closed.' : 'So reminders ring even when the app is closed.', appInfo.notify ? btn('ptestnote', 'Test') : btn('appnotify', 'Allow', true)) +
    appRowHTML(appInfo.usage, 'Phone tracking', appInfo.usage ? 'On. See ColorTracker → Phone.' : 'See which app you opened, exactly when and for how long. Stays on this phone.', appInfo.usage ? btn('phopen', 'Open') : btn('phallow', 'Turn on', true)) +
    (appHas('health') && appInfo.health !== 'no' ? appRowHTML(state.ui.hcOn, 'Watch: sleep and workouts', state.ui.hcOn ? 'Fill in ColorTracker by themselves. Steps show in Days.' : 'From Samsung Health, into ColorTracker by itself. In Samsung Health, first turn on Settings → Health Connect.', state.ui.hcOn ? '' : btn('hcconnect', 'Connect', true)) : '') +
    '</div>' + (appHas('askAt') ? '<p class="label">Evening question</p><p class="small">"How was today?" with five faces in the notification. Tap one, done. Silent, and only if the day isn\'t rated yet.</p><div class="daterow">' + [[1260, 0], [1290, 0], [1350, 0], [1410, 0], [-1, 1]].map(function (x) {
      const on = state.settings.dayAsk === x[0];
      return '<button class="btn small aps-ask' + (on ? ' on' : '') + '" data-action="appask" data-m="' + x[0] + '" aria-pressed="' + on + '">' + (x[1] ? 'Off' : fmtTime(midnight(now()) + x[0] * MIN)) + '</button>';
    }).join('') + '</div>' : '') + '<p class="label">Home-screen widgets</p>' + (appInfo.pin
      ? '<div class="aps-w">' + (appHas('now') ? btn('appwidget" data-w="now', '⏱ Now') : '') + btn('appwidget" data-w="day', '😄 Two-tap day') + btn('appwidget" data-w="tasks', '✓ Today\'s tasks') + (appHas('habits') ? btn('appwidget" data-w="habits', '🔁 Habits') : '') + btn('appwidget" data-w="year', '🟩 Year of days') + '</div>'
      : '<p class="small">Hold an empty spot on your home screen → Widgets → TaskStack.</p>') +
    '<p class="small">App ' + esc(appInfo.app) + ' · pages v' + esc(appInfo.web) + '. New features arrive by themselves when you\'re online.</p>' +
    '<div class="row"><button class="btn" data-action="close">Close</button></div>';
}
function openAppSetup() { openSheet({ type: 'appsetup' }, appSetupHTML()); }
function refreshAppSetup() { if (sheetCtx && sheetCtx.type === 'appsetup') refreshSheet(appSetupHTML()); }
actions.appsetup = function () { readAppInfo(); openAppSetup(); };
actions.appask = function (el) { state.settings.dayAsk = Number(el.dataset.m); state.settings.updatedAt = now(); save(); refreshAppSetup(); };
actions.appnotify = function () { APP.askNotify(); };
actions.appwidget = function (el) { APP.addWidget(el.dataset.w); };
actions.phopen = function () { closeSheet(); setTimeout(function () { doShortcut('phone'); }, 350); };

// ---------- app → page ----------
window.appEvent = function (name, data) {
  if (name === 'launch') appLaunches();
  else if (name === 'actions') appQueue();
  else if (name === 'leave') { dyFlush(); noteSaveNow(); appPush(); }           // sent before the page itself notices it's being left
  else if (name === 'speech') appSpeechEvent(JSON.parse(data));
  else if (name === 'phone') { readAppInfo(); phoneNews(); healthAsk(); }
  else if (name === 'health') healthNews(JSON.parse(data));
  else if (name === 'info') {
    readAppInfo();
    refreshAppSetup();
    if (typeof refreshRemSheet === 'function') refreshRemSheet();
    if (sheetCtx && sheetCtx.type === 'task') refreshTaskSheet();
  }
};
// ---------- a second copy, for when Android closes the app before the page has saved ----------
const APP_SAVED = 'taskstack.savedAt';
let appKeptText = '';
function appStamp() { if (!appReady) return; try { localStorage.setItem(APP_SAVED, String(now())); } catch (e) {} }        // called by save(); not while starting, or the check in appRestore() would always say "newer"
function appKeep() {
  if (!appHas('keep')) return;
  const at = Number(localStorage.getItem(APP_SAVED)) || 0;
  const text = JSON.stringify({ at: at, state: state, sync: sync });
  if (text === appKeptText) return;             // nothing changed since last time
  APP.keep(text);
  appKeptText = text;
}
// On start: is the second copy newer than the page's own? Then merge it in (the newest edit of each item wins).
function appRestore() {
  if (!appHas('kept')) return;
  let k = null;
  try { k = JSON.parse(APP.kept() || 'null'); } catch (e) {}
  if (!k || !k.state || k.at <= (Number(localStorage.getItem(APP_SAVED)) || 0)) return;
  state = normalize(mergeState(state, normalize(k.state)));
  if (k.sync && (k.sync.signedIn || (k.sync.asked || []).length) && !sync.signedIn) { sync = k.sync; saveSync(); }
  save();
  renderAll();
}
function startApp() {                      // last line of main.js
  if (!IN_APP) return;
  document.documentElement.classList.add('in-app');
  appRestore();
  appReady = true;
  document.querySelector('#syncPrompt span').textContent = 'Sign in to bring in everything from the website and keep both the same.';
  if (!CSS.supports('color', 'color-mix(in srgb, red, blue)')) {
    $('storeNote').textContent = 'Your phone\'s web engine is old, so some things look wrong here. Update "Android System WebView" (or Chrome) in the Play Store.';
    $('storeNote').hidden = false;
  }
  appQueue();
  appPush();
  appColours();
  APP.ready();
  appLaunches();
  phoneNews();
  new MutationObserver(function () { setTimeout(appColours, 30); }).observe($('sheetWrap'), { attributes: true, attributeFilter: ['class', 'hidden'] });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') appPush(); else appQueue(); });
  setInterval(function () { if (document.visibilityState === 'visible') appPush(); }, 5 * MIN);     // the 60-day / 14-day windows move on
  if (!state.ui.appHello && !sheetOpen()) {
    state.ui.appHello = true;
    save();
    setTimeout(function () { if (!sheetOpen()) openAppSetup(); }, 700);
  }
}
