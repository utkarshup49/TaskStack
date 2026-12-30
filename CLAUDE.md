# TaskStack: notes for Claude

Read this before changing anything. Both Claude Code (on Utkarsh's PC) and Claude chat (on his phone) work on this repo, so the code on GitHub is the source of truth.

## Before you start / when you finish
- Start: `git pull` (or `git fetch` + rebase) so you have the latest commits from the other side.
- Finish: commit and `git push`. Unpushed work is invisible to the other session.
- Read recent `git log` messages to see what changed and why.

## Commits
- Author and committer: **Utkarsh Pareek <utkarshpareekss@gmail.com>** (already set in this repo's git config).
- **Never** add `Co-Authored-By: Claude`, "Generated with Claude", or any other Claude/AI attribution line to commit messages or PRs.
- Split a piece of work into several small commits (roughly 5 to 25, one per change he could want to undo on its own), each with a clear message and each leaving the app working. Don't squash a whole release into one commit.
- Message style: one short line saying what changed, e.g. `ColorTracker: tap a block to lock it`. Group a release as `v0.x: ...`.

## How Utkarsh likes the code
- Plain HTML, CSS and JavaScript. No framework, no build step, no npm packages in the app.
- Simple, beginner-readable syntax (`function`, `forEach`, clear names), but correct and efficient logic. Short comments that explain *why*.
- Each file starts with a comment block saying what it does.
- Prefer small focused edits over rewrites unless a rewrite is clearly simpler.

## How he likes to be answered
- Actionable bullet points and step-by-step instructions, not long paragraphs.
- When finishing a feature: say what changed, how to test it on his phone, and what's still missing. He may ask for a self-rating (out of 10) per change; be honest, not generous.

## Project layout
```
index.html             page layout (all sections, tabs, sheet, command bar, toast)
css/app.css            design system: colour tokens, dark mode, animations, all component styles
js/core.js             helpers, saved data (load/save/normalize), merge for sync, undo, toast,
                       sounds + vibration, bottom sheet (swipe-down + back button), box menu,
                       quick-add parser (parseQuickAdd)
js/app.js              v0.22: everything for the Android app (IN_APP, APP = TaskStackNative, appHas('name')): what it's sent (reminders, widgets, timer,
                       now, habits), taps that come back (appQueue), sign-in, saveBlob() for every download, voice, bar colours, App set-up sheet
js/repeat.js           repeating tasks: rule maths, "every ..." parser, Repeat picker, stacking copies,
                       the "how it comes back" explanation
js/lists.js            lists (College, Projects ...): chip filter bar on Tasks/Matrix/Calendar,
                       Edit lists sheet, /list quick-add lookup (listByToken), listPickHTML
js/remind.js           in-app reminders: reminderAt, 15 s checker, reminder sheet (Done/Snooze/Tomorrow),
                       notifications (sw.js handles their buttons), Reminders part of the task sheet
js/matrix.js           shared task rows (taskHTML), tick/swipe/hold-drag gestures,
                       task details sheet, Eisenhower matrix + "Not sorted" tray,
                       per-box add pop-up (+) and rename (...)
js/tasks.js            Tasks list, the main view (grouped by date)
js/calendar.js         Calendar drawing: Agenda / Day / 3 days / Week (hour grid) / 2 weeks / Month / Year;
                       days off shaded; future repeats (ghosts), multi-day bars, ColorTracker strip, habit ticks,
                       week numbers; side card + phone day sheet (calPeekHTML)
js/calplus.js          Calendar moving + finding: drag (move / resize / range-add), move mode, drawer
                       (no date / overdue), View options sheet, search, jump to date, zoom, swipe
js/tasksplus.js        Tasks on a big screen: side panel (Today: progress, Top 3, habits, timeline | Calendar: month,
                       next 7 days), task details docked in the panel, Board layout, HTML5 drag and drop
js/focus.js            pomodoro, intent/reflection, growing plant, ambient sound, 7-day chart
js/habits.js           habits as tiles (last 21 days each), strength score, milestones; details sheet with stat cards,
                       a tickable month calendar (streaks join into bands) and a 12-month chart
js/colortracker.js     ColorTracker (paint the day hour by hour)
js/kinds.js            smart categories: every activity gets a kind (sleep, productive, workout, selfcare,
                       social, leisure, waste, travel, other) from an English + Hinglish word list;
                       unclear names are asked once; review sheet; value −2..+2; productive sub-kind; list link
js/ctstats.js          ColorTracker stats engine (numbers only): ctStats(from, to) → days, sleep, productive,
                       waste, other kinds, links, typical day, recipe, transitions, trends, plan vs actual, scores
js/ctview.js           Paint | Stats switch, Stats page (7 tabs incl. Compare + range; laptop: left rail with tabs + key
                       numbers, right rail with today so far + insights + records, cards in CSS columns), day card, insights + unlock ladder,
                       weekly report, Wrapped (+ PNG), Year in pixels, periods, records
js/ctcharts.js         chart read-outs (data-tip + tipAttr, tap / slide / hover), chartHTML() builder (bars, stacks, ranges, lines, goal lines),
                       and the v0.19 charts (day rings, each-day stack, score / sleep / productive / waste trends, month race, workout log)
js/ctlog.js            live mode / going to sleep, gaps + smart fill, copy yesterday, day templates, notes + 👍/👎,
                       gap reminders, goals + budgets, ideal day, 7-day challenges, CSV export, month poster
js/ctexport.js         Export my time log: last N days (1–365) as AI-ready text (+ your question), JSON or CSV; copy / download
js/phone.js            ColorTracker → Phone (app only): days, hours, apps, every opening, week vs week, fills empty ColorTracker time, sleep guess
js/health.js           sleep / workouts / steps from a watch through Health Connect (app only)
js/notes.js            Notes (v0.16): notebooks (Daily = a page per date, Page = one long note), list / search / week view,
                       plain-text editor with a small markdown subset + read view, copy previous day, line → task, voice typing,
                       streaks, notes in the Calendar day card (calNotesHTML)
js/days.js             Days (v0.21): two-tap day (mood + activities + main line), last-7-days strip, day sheet, edit activities
js/dayscal.js          Days → Calendar (v0.23): month of what went good (star, words in the square on 900px+) + the list under it
js/dayyear.js          Days: the year grid (portrait on phones, landscape from 700px, CSS only) + activity highlight / average mood
js/library.js          Days → Library: movies, shows, books, games (Now / Next / Done), linked to days
js/memories.js         Days: the memories card
js/autohabits.js       habit.auto (ticks itself from ColorTracker or "no phone at night"), dayGuesses(k) = dashed chips in Days
js/fresh.js            Start fresh: sort late tasks after days away; late tasks folded into one line when there are more than 5
js/yearwrap.js         "Your 2026": cards per section with monthly bars, saved as an image (personal cards left out by default)
js/plan.js             banner, Plan your day, Wrap up, Weekly review, Logbook, Countdowns, Templates,
                       day notes (state.days), completionsByDay()
js/profile.js          avatar + profile sheet: stats, level/XP, goals, reminder settings, sections on/off,
                       download/restore/CSV, shortcuts sheet (no delete-all: removed on purpose in v0.14), what's new
js/sync.js             Google sign-in (redirect, no server) + Google Drive sync
js/telegram.js         Reminders sheet (channels, coming up, defaults for new tasks) + Telegram: sends coming reminders to the
                       Cloudflare Worker, applies "Done" pressed in Telegram (tgSync, comingReminders)
js/navbar.js           phone bottom bar: which sections sit in the bar (ui.tabBar), the More button + "All sections" sheet
js/main.js             section switching, settings sheet, Ctrl+K command bar, keyboard, start-up
sw.js                  service worker (offline)
android/               the Android app (Kotlin). README.md there: how to build, sign, release, and what each file does
worker/                NOT part of the app: the Cloudflare Worker that sends Telegram reminders (worker.js, README.md with
                       Utkarsh's setup steps, wrangler.toml). He pastes worker.js into the Cloudflare dashboard after it changes.
manifest.webmanifest   install-as-app info
```
**Name clashes break things silently** (v0.10 shipped one: ColorTracker's day card replaced the Calendar's). Before committing run
`grep -ho "^function [A-Za-z0-9_]*\|^const [A-Za-z0-9_]*\|^let [A-Za-z0-9_]*" js/*.js | awk '{print $2}' | sort | uniq -d` (must print nothing),
and give new CSS classes names no other section uses (check with grep first).
Scripts are plain `<script>` tags sharing globals, loaded in this order:
core, app, repeat, lists, remind, matrix, tasks, calendar, calplus, tasksplus, focus, habits, colortracker, kinds, ctstats, ctview, ctcharts, ctlog, ctexport, phone, health, notes, plan, days, dayscal, dayyear, library, memories, autohabits, fresh, yearwrap, profile, telegram, navbar, sync, main. Top-level names must be unique across files.
Click handlers are registered as `actions.<name> = function (el, e) {...}` and triggered by `data-action="<name>"`.

## Must-do on every change
- **Bump `CACHE_NAME` in `sw.js`** (taskstack-v6 → v7 ...) or installed phones keep the old version.
- If you add a file, add it to the `FILES` list in `sw.js` and a `<script>`/`<link>` in `index.html`.
- Test at phone width (390px) and laptop width, light and dark mode, with no console errors.
- Never break saved data: add new fields in `normalize()` in core.js with safe defaults.

## Data (localStorage key `taskstack.v1`)
- One object: `tasks`, `habits`, `sessions`, `ranges` (ColorTracker), `categories` (ColorTracker activities), `lists`, `days`, `countdowns`, `templates`, `settings`, `timer`, `ui`. All the arrays sync and merge by id.
- Every item has `id` and `updatedAt`. Deletes set `deleted: true` (kept so sync can spread deletes).
- `mergeState()` merges two copies: newer `updatedAt` wins per item; habit ticks merge per day. Google Drive sync (sync.js) uses it.
- **Every edit must bump `updatedAt`** (habit ticks: `done[day].at`), or sync won't see it.
- `timer` and `ui` stay on the device and are never uploaded. Sync's own info (token, file id) is in localStorage key `taskstack.sync`.
- Calendar: `settings.offDays` = weekdays shaded as days off (0 = Sun … 6 = Sat, default [0, 6]; syncs). `ui.calMode` = the view (device-only).
  v0.11: a timed block is as tall as `task.est` (60 min if none); dragging its bottom edge sets `est`. `task.endDate` (midnight or null) = last day
  of a multi-day task ("Runs until" in the task sheet); multi-day tasks always sit in the All day row; moving one moves endDate too.
  Settings (sync): calWeekStart (1 Mon / 0 Sun, Calendar only; `weekStart()` stays Monday for weekly reviews, use `calWeekStart()` in the Calendar),
  calWeekNums, calFrom / calTo (hours shown), calShowDone, calRepeats, calCt, calHabits. Device-only ui: calFilter { q: [0-4], tags: [] }, calDrawer ('nodate' | 'late' | null).
  Ghosts = future dates of repeating tasks from `repeatGhosts()`: copies with `ghost: true` and the real id, never ticked/dragged, never saved.
  Use `tasksByDay(from, to)` (with a range = with ghosts), `calShows(t)` for the filters, `calPlaceTask()` to put a task on a day.
  Drag: mouse = press + move 6px; touch = hold 380 ms then move (touchmove preventDefault). After a drag `calNoTapUntil` eats the one click that follows.
- Repeating tasks: `task.repeat` = { unit day|week|month|year, every, days[], monthBy date|nth|workday, monthDay (-1 = last), nth (-1 = last), wd, mode fixed|after|stack, start, until }. fixed/after: ticking logs `task.history` and moves the date (never onto a past day). stack: one copy per date, same `seriesId`, id `seriesId_YYYY-MM-DD`, max 5 open; lists show only the oldest open copy with a "N stacked" button. Use `setupRepeat()` when adding, `applyTaskRepeat()` when editing.
- Box names: `quadName(q)` / `quadSub(q)` (core.js), renamable, stored in `settings.quadNames` so they sync. Never read `QUADS[i].name` directly for display.
- Task: `title, q (1-4 or null = not sorted), due (ms or null), hasTime, deadline (ms or null), done, doneAt, subtasks[], tags[], notes, listId, reminders[], someday, evening, est (minutes or null), top (dayKey when it's one of that day's top 3)`.
- New tasks: after `newTask()` call `finishNewTask(task, parsed)` (core.js): applies /list, ~estimate, someday and the default reminder.
- Adding with all options (v0.12): "+" next to Add (Tasks) and "All options" in the quick-add pop-up call `openNewTaskSheet(parsed, extra)` (matrix.js).
  It pushes a hidden `draft: true` task so the normal task sheet works on it; `liveTasks()` skips drafts. "Add task" / Enter / closing with a name
  removes `draft`; Cancel or no name removes it from `state.tasks`. normalize() cleans up drafts left by a closed app.
- Task sheet: a sticky top bar (`.tsh-bar`) holds Mark done, Delete, Close (or Cancel / Add task for a draft). Use `.tsh-bar` for other long sheets too.
- Task sheet + add pop-up (v0.17): one line per detail, built with `propRowHTML({ key, act, open, icon, label, value, set, body })` (matrix.js).
  Only the open row's editor is in the page: `tshSec` (task sheet, `tshOpen(key)` opens one: date, repeat, remind, list, box, deadline, est, tags)
  and `addSec` (add pop-up). Quick date buttons come from `datePicksHTML()` and must show `.on` for the picked day. Don't add always-open blocks of buttons back.
  Repeat editor: presets + one summary line (`rpSummaryHTML`); mode / ends / monthly details sit behind "More options" (`rpMore`).
- Tasks add bar (v0.17): `#taskForm.composer`. `#taskPick` holds 3 quiet chips (date, box, More options) and only shows while the form has class
  `open` (`composerSync()`: focused, text typed, or something picked). Date / Box open `#popMenu` (`openPop` / `closePop` in core.js, `popKey`).
  Add with nothing typed = `actions.newfull` (the full New task sheet). The help text lives in the Tips sheet (`actions.tasktips`).
- Task rows (v0.17): details under the title are plain text (`.task .meta .chip` has no background); the box button is a small dot on phones
  (name shown from 900px). Folded groups (Scheduled / Someday / Completed) are bare lines, not cards. Today's header shows done/total + a thin bar.
- Tasks on a laptop (v0.13, tasksplus.js): 1100px+ in List layout = list left, panel right. Opening a task there "docks" it: the same `#sheet`
  element is moved into `#taskPaneDock` and `sheetCtx.docked = true`, so every sheet listener keeps working. `openSheet`/`closeSheet` are wrapped
  (opening any other sheet undocks first). Use `sheetOpen()` (core.js) instead of `!!sheetCtx` when asking "is a pop-up in the way?".
  Layout: `ui.taskLayout` 'list' | 'board' (board 900px+), `ui.taskPane` 'today' | 'cal'. Drop targets carry `data-tpdrop` ("day:<ms>", nodate, later, someday);
  the timeline is `.tpt-grid`. Habits: `HABIT_DAYS = 21`, tile classes `.htile` / `.h21*`; `ui.habitLayout` 'tiles' | 'compact'
  (unset = tiles on 900px+, compact rows of 7 days on phones; compact = `renderHabitRows()`).
- Task rows (v0.15): flat, list colour = short bar via `.task-inner::before`, dividers via `.task + .task::before`. Steps render inside the row
  (`subtasksHTML`, `.tsubs`, `actions.subtick`); pass `{ nosubs: true }` to taskHTML to hide them. Done tasks show only the count chip.
- Theme: the sun/moon button in the top bar (`actions.themetoggle`, `isDark()`); Settings has System / Light / Dark. Settings opens from the gear in the profile (`.psettings`).
- Lists: `state.lists` = { id, name, color, order }. Default ids personal/college/extra/projects/growth with updatedAt 1 (so devices don't duplicate them). `listOf(t)` always returns a live list. The filter is `ui.listFilter` (device-only, shared by Tasks/Matrix/Calendar); views use `listVisible(t)`. New tasks go to `defaultListId()` (the one list being viewed, else `settings.defaultList`).
- Reminders: `task.reminders` = { id, type 'due' (mins before its time, or before `settings.remindHour` on its day) | 'dl' (mins before remindHour on the deadline day) | 'abs' (at) , snooze? }. `reminderAt(t, r)` gives the moment. What fired is device-only in localStorage `taskstack.fired`. Only works while the app is open/recent; Telegram/web push need a server (not built yet).
- Telegram reminders (v0.18): settings `tgUrl` (Worker address, '' = off) and `tgKey` (random id, made on first save) sync. Device-only
  localStorage `taskstack.tg` = { fp, at, linked, bot, name, error }. `tgSync()` posts `comingReminders()` (next 60 days, text with real dates,
  never "Today") to `/sync` when the list changes or every 30 min; the reply's `actions` ({ type: 'done', t: taskId }) tick tasks.
  Worker API: POST /sync, /status, /test, /unlink (JSON with `key`), POST /tg (Telegram webhook), GET /setup?key=SETUP_KEY. One KV key "store".
  If you change what the app sends, change worker.js too and tell Utkarsh to redeploy it.
- Someday tasks have no date and are hidden from Today, the Matrix and Calendar (a folded group at the bottom of Tasks). Setting a date clears `someday`.
- `state.days`: { id: "YYYY-MM-DD" (planned, wrapped, mood 1-5, note) or "wYYYY-MM-DD" = week starting that Monday (reviewed, note) }. The Notes "Days" notebook (id `journal`, called Journal before v0.23) IS this: Days, Notes and Wrap up all edit the same entry.
- Sessions also store `distractions` and `listId`.
- Notes (v0.16): `state.notebooks` = { id, name, type 'daily'|'page', icon (emoji), color, pinned, order, builtin }; `journal` is built in
  (normalize re-adds it). `state.notes` = { id: nb + '_' + "YYYY-MM-DD" (daily) or nb + '_page', nb, day, text }. Journal text lives in
  state.days, never in state.notes. Use `noteText(nb, day)` / `setNoteText(nb, day, text)`. Text is plain markdown: # / ## headings,
  - bullets, 1. numbers, - [ ] / - [x] boxes, > quote, ---, **bold**, *italic*, ~~strike~~, links. Days are normal midnight days.
  Settings (sync): calNotes (laptop day card, default on), calNotesPhone (phone day sheet, default off). Device ui: noteLast.
- Days (v0.21): lives in `state.days` entries: `mood` 1-5 (shared with Wrap up), `did` [activity ids], `main` (the heading, one line), `note` (the text), `good` (one good thing per line).
  `state.dayActs` = { id, name, icon, order, lib: null | 'watch' | 'book' | 'game' }. `state.library` = { id, title, kind movie|show|book|game,
  status next|now|done, rating 0-5, note, days [dayKey] }. Naming an item on a day ticks the matching activity (`libTickAct`).
  v0.23: `dayPlain(k)` = all words of a day, `dayPageHTML(k)` = the day to read, `dyTitleHTML` / `dyGoodHTML` = the boxes used in Days AND Notes
  (`data-dy` main | note | good inside `.dy-ed[data-day]`). In Notes use `notePlain()` / `noteReadHTML()`, not `noteText()`, when showing any notebook.
  Text boxes with class `growbox` grow with the text (CSS field-sizing, `growAll(root)` after drawing for older browsers).
  Page state: `dyPage` home | year | cal | library, `dySel`. Typed text goes through `dyPending` / `dyFlush()`: call `dyFlush()` before any redraw.
  `dyFacts(k)` = what the app already knows about a day (tasks, habits, tracker), so nothing has to be typed twice.
  Tone: Days must stay free of guilt: no overdue tasks, no broken streaks, no red counts. Memories skip days rated 1-2 and never quote the
  Journal text of an unrated day. Mood colours are `--mood1..5` (red, orange, yellow, green, blue).
- Phone bottom bar (v0.16): `ui.tabBar` = ordered section ids in the bar (default tasks, calendar, habits, colortracker, days; 2–6), the rest live
  in More. `ui.moreBtn === false` hides More (turned back on in Settings). Off = `settings.hiddenTabs` (hidden everywhere). 900px+ shows all.
- ColorTracker stats (v0.10): category gets `kind, sub, value, listId, kindSure, kindSet`; range gets `note, worth (1/-1)`.
  `state.periods` = { id, name, start, end } (YYYY-MM-DD). Settings: sleepNeed, ctNudge, ctGoals, ctBedBy (late minutes: 1500 = 1 am),
  ctIdeal, ctChallenges, ctBadges, dayTemplates, ctKindsReviewed. Device-only ui: ctRange, ctLive {cat,start}, ctSeen, ctRecords.
  Stats days are calendar days; a night belongs to the day you woke up; a day counts once ≥ 50% painted (today never).
  Unlock ladder by all-time days with 12h+ painted: 1 / 3 / 7 / 14 / 30 / 90. renderColor() is wrapped in ctview.js
  (draws the Stats page or the Paint page + day card + live block). Meal stats only appear if an activity name looks like a meal.
  Paint page order: tools + grid first, then the day card, then the side cards. On phones the tools bar is NOT sticky (one smooth scroll).
  Stats: swipe left/right switches tabs; "Activities" (top right) opens the kinds sheet. It never pops up by itself.
- Settings added in v0.9 live in `SETTING_DEFAULTS` (core.js): dailyGoal, workHours, remindDefault, remindHour, defaultList, profileName, hiddenTabs, nudges.
- Tasks with no date show in Today. `taskDate(t)` = due, or deadline if there's no due.
- Far-off tasks (`isFarOff(t)`: planned date more than 6 days ahead): hidden from the Matrix (a note under it counts them), folded into a collapsed "Scheduled" group in Tasks, always shown in the Calendar. Ticking one asks "Done already?" first (`askDoneEarly`), because one stray tick on a repeating task silently moves it a whole month on. A task with only a far deadline stays visible.
- Snapshot before a change (`snapshot('label')`) so Undo works; show `toast(msg, { undo: true })` for anything destructive.

## Android app (v0.22)
- The app shows THIS website's files from its own copy, and downloads newer ones when `CACHE_NAME` on the website is higher. So page changes reach the
  app by pushing, without a new APK. A new APK is only needed when something in android/ changes (then: versionCode + 1, see android/README.md).
- The page can be newer than the installed APK: check anything new with `appHas('name')`, never rename or remove a method in Bridge.kt.
- Widgets and notifications never change data themselves. They queue `{ type: done | snooze | mood | act | live | habit }`, and `appQueue()` applies it.
- Every download goes through `saveBlob(name, blob)`; links open in the phone's browser; `Notification`, `serviceWorker` and speech don't exist there.
- Phone use and health data stay on the phone. Only blocks painted into ColorTracker sync.
- Sign-in: the browser can report "closed" before OR after it delivers the real answer, so `sync.asked` keeps every open request for 30 minutes and a bare
  "closed" only counts if nothing follows within 2.5 s. An answer nobody asked for is never taken silently: it shows the account and asks (`appUnknownAnswer`).
- **The app never opens the browser by itself** (Utkarsh, v0.24: it flashed up on every start). A key that ran out: `appRenew()` tries `APP.googleQuiet` (nothing on
  screen), and if that fails the cloud turns red and waits for a tap. `sync.quiet` / `sync.quietBad` remember how the quiet way went.
- Widgets with a date (Habits, Two-tap day; app 1.1): `Look` in Widgets.kt keeps the day each widget shows, up to 14 days back, and returns to today after 5 minutes.
  Every tap carries its own day. The page sends `habits.done` = { day: [ids] } for 15 days (`appHabitData`). Two-tap day has a one-row layout (w_day_small).
- Speed: use `withCtIndex(fn)` around anything that asks for many days of ColorTracker, and don't call `ctStats` for all time on start-up.

## Gestures he asked to remove (don't bring them back)
- No swipe on task rows (right = done, left = delete). Rows only have hold (box menu; drag in the Matrix).
- Calendar: no pinch / Ctrl+scroll zoom, no haptic() calls anywhere in calendar.js / calplus.js. Paging needs one long sideways
  swipe (40% of the width, at least 130px, not from the screen edge, not slanted).

## Sleep-to-sleep days (ColorTracker)
- A day runs from one main sleep's start to the next. Up to 48 h AWAKE (counted from waking up, `LONG_AWAKE`) stays ONE day,
  even across two dates (Utkarsh's rule, v0.20). Only past 48 h is the stretch cut at each midnight and marked estimated.
  A day with more than 26 h awake shows both dates in its title (`ctDayTitle`). Tests: v20.py.

## Charts (ColorTracker stats)
- Every chart element that shows a value carries `data-tip` (build it with `tipAttr(title, line, line)`), never `title=`. Bar-like charts get
  `data-scrub="x"` on their container so a finger can slide across; grids get `data-scrub="xy"`. New charts should use `chartHTML()`.
- Read-outs must be exact and in plain words ("Went to bed 10:15 PM", "Woke up 4:15 AM"), never "undefined"/"NaN" (v19.py checks this).
- When writing a file from Python, read it into a variable first, check it, then write. `open(p, 'w').write(open(p).read()...)` empties the file
  (this wiped sw.js in v0.18).

## Design rules
- Matrix on phones (under 600px): boxes stack in one column at full width, flat; `#matrixJump` bar on top; rows show the box dot (`.quad .boxbtn`). The 2 x 2 grid is for 600px+.
- Layout: phone/tablet = bottom tabs; 900px+ = tabs become a left sidebar and the Matrix and ColorTracker fill the whole width (other views max 1400px).
- Matrix: no add box on the page. Each box has its own + (shown on hover on a laptop, always on touch) that opens the add pop-up; tap a box title or ... to rename it.
- One signature colour per section (`--c-tasks`, `--c-cal`, `--c-matrix`, `--c-focus`, `--c-break`, `--c-habits`, `--c-ct`, `--c-notes`, `--c-days`); the active section sets `--accent`.
- Quadrants: `--q1` red, `--q2` blue, `--q3` mustard, `--q4` slate. Keep every colour clearly different from the others, in light and dark mode (he dislikes colours that look alike).
- Use colour tokens, never hard-coded hex in components.
- Motion: 150–300 ms, springy, never blocks the next tap; respect reduced motion.
- Depth (trial on ColorTracker, "ColorTracker look" block in app.css): buttons are raised (coloured border, solid ledge `--edge` under them, soft `--drop` shadow; pressing pushes them down), cards float with an accent strip on top, activity chips are tinted in their own colour and the chosen one is filled. Tokens: `--raise --raise-line --edge --drop --hi`. If Utkarsh approves it, spread it to the other sections, each in its own colour.
- Nothing destructive happens by accident: confirm via Undo, require a deliberate gesture (hold, swipe past a threshold, pen button that turns itself off after one stroke).

## ColorTracker rules (his own feature, keep these)
- Pick a colour, tap **Pen**, drag; the pen turns off after one stroke. With the pen off, the grid scrolls and a tap selects a block.
- New paint never covers logged time (it fills only the gaps). Selected blocks can be stretched, recoloured, locked, deleted.
- Times are stored exactly (to the minute), no 5/10-minute snapping.
- New users start with 10 activities (`defaultCategories()` in core.js): Sleep, Work / Study, Essentials, Meals, Workout, Social, Leisure, Rest / Break, Time waste, One-off, each with its kind set. Specific ones (College, Office, projects) are the user's to add. Defaults carry `bornAt`; on a device's first sync, untouched + unpainted defaults are dropped if the account already has activities (sync.js `applyRemote`).
- "One-off" activity (category `oneoff: true`, id `oneoff`, striped): for rare things. After painting it, a sheet asks "What was this?" and the name goes in `range.label`. Entries, totals (one line per name) and the grid show the name; One-off blocks never join their neighbours. Use `rangeName(r)` for display.
- One continuous timeline; "Sleep to sleep" and "24-hour" are two views of it. Sleeps < 1 h apart merge. A sleep of at least `settings.napHours` (default 3.5 h, slider 0.5–6 h in ColorTracker Settings, syncs) starts a new day; shorter sleeps are naps (tagged "nap" in Entries) and never start a day, except when no big sleep is within 14 h: then the longest short sleep (≥ 1 h) in that stretch starts the day. More than 48 h awake is split at midnight and marked estimated. The 24-hour view is always midnight to midnight.

## Roadmap (next, in order)
1. ~~Repeating tasks~~ (done: repeat.js)
2. Reminders: ~~in-app~~ (done: remind.js), ~~Telegram via a Cloudflare Worker~~ (done: telegram.js + worker/, v0.18). Next: web push from the same Worker, a morning summary message. WhatsApp only later (paid per message).
3. ~~Google Drive sync~~ (done: sync.js, file `TaskStack/taskstack-data.json` in the user's Drive)
4. Plan vs actual: time-block tasks on a day timeline and compare with ColorTracker
5. ~~Lists~~ (done: lists.js)
6. ~~Weekly review, countdowns, morning plan~~ (done: plan.js). Still: snooze swipe, Google Calendar events (read-only)
7. ~~Journal~~ (done: Notes, v0.16). Maybe later: photos, hashtags, reminders, export
8. Teams / shared lists (a list file shared through Drive)
9. ~~Android app~~ (done: android/, v0.22). Waiting on Utkarsh: register the app in his Google Cloud project (steps in android/README.md),
   then sign-in renews by itself; no code change needed.
