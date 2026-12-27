import json, re, subprocess, sys, time, urllib.request, websocket
O = sys.argv[1]; P = 'io.github.utkarshup49.taskstack'; res = []
def adb(*a, t=90):
    try: return subprocess.run(['adb', *a], capture_output=True, text=True, timeout=t).stdout
    except Exception as e: return 'ERR ' + repr(e)
def sh(c): return adb('shell', c)
def shot(n): open(O + '/' + n + '.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
def ok(n, c, more=''): res.append(('ok   ' if c else 'FAIL ') + n + ('' if c else '  -> ' + str(more)[:500])); print(res[-1], flush=True)
def ev(js, tries=8):
    for _ in range(tries):
        try:
            pid = sh('pidof ' + P).split()[0]
            adb('forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid)
            pages = json.load(urllib.request.urlopen('http://localhost:9333/json', timeout=5))
            ws = websocket.create_connection([p for p in pages if 'TaskStack' in p['url']][0]['webSocketDebuggerUrl'], timeout=15, suppress_origin=True)
            ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {'expression': js, 'returnByValue': True, 'awaitPromise': True, 'userGesture': True}}))
            while True:
                m = json.loads(ws.recv())
                if m.get('id') == 1: break
            ws.close(); r = m['result']
            return ('JSERR ' + r['exceptionDetails'].get('exception', {}).get('description', '')) if 'exceptionDetails' in r else r['result'].get('value')
        except Exception as e: err = e; time.sleep(1.5)
    return 'EVERR ' + repr(err)
def ui():
    sh('uiautomator dump /sdcard/u.xml'); return sh('cat /sdcard/u.xml')
def find(text, x=None):
    x = x or ui()
    for m in re.finditer(r'<node [^>]*>', x):
        n = m.group(0); t = re.search(r' text="([^"]*)"', n).group(1); d = re.search(r'content-desc="([^"]*)"', n).group(1); i = re.search(r'resource-id="([^"]*)"', n).group(1)
        if re.search(text, t) or re.search(text, d) or i.endswith('/' + text):
            a = list(map(int, re.findall(r'\d+', re.search(r'bounds="([^"]*)"', n).group(1)))); return ((a[0] + a[2]) // 2, (a[1] + a[3]) // 2)
def tap(text, wait=1.5):
    p = find(text)
    if p: sh('input tap %d %d' % p); time.sleep(wait)
    return p
def front(): return sh('dumpsys activity activities | grep -m1 -E "ResumedActivity"')
def start(extra=''): sh('am start -W -n %s/.MainActivity %s' % (P, extra)); time.sleep(2.5)
def step(n, f):
    try: f()
    except Exception as e: ok(n, False, repr(e))

def first():
    ok('page runs in the app', ev('IN_APP && appReady') is True, ev('document.title + location.href'))
    ok('set-up sheet', ev('sheetCtx && sheetCtx.type') == 'appsetup')
    i = ev('appInfo'); print('INFO', i, ev('navigator.userAgent')); ok('app info', isinstance(i, dict) and i['notify'] and i['exact'], i)
    print('SIZE', ev('[innerWidth, innerHeight, devicePixelRatio, document.documentElement.scrollWidth]')); ok('not too wide', ev('document.documentElement.scrollWidth <= innerWidth') is True)
    ok('fonts', ev("document.fonts.ready.then(() => document.fonts.check('600 16px \"IBM Plex Sans\"'))") is True)
    for v in ['tasks', 'calendar', 'matrix', 'focus', 'habits', 'colortracker', 'notes', 'days']:
        ev("sheetCtx && closeSheet(); showView('%s')" % v); time.sleep(1.2); shot('02-' + v)
def signin():
    ev("showView('tasks'); actions.syncsignin()"); time.sleep(9); shot('03-google'); print('FRONT', front()); ok('sign-in opens the browser', 'taskstack' not in front(), front())
    sh('input keyevent 4'); time.sleep(1.5); sh('input keyevent 4'); time.sleep(1.5)
    if 'taskstack' not in front(): start()
    ev("sync.nonce = 'appcTEST'; saveSync()")
    sh("am start -a android.intent.action.VIEW -d 'taskstack://auth?state=appcWRONG&access_token=EVIL&expires_in=3600&scope=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive.file'"); time.sleep(2); ok('forged link refused', ev('!sync.token') is True, ev('sync'))
    sh("am start -a android.intent.action.VIEW -d 'taskstack://auth?state=appcTEST&access_token=T1&expires_in=3600&scope=email%20https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive.file'"); time.sleep(2)
    s = ev('sync'); ok('answer from the browser accepted', isinstance(s, dict) and s.get('signedIn') is True, s); ev("sync = {}; saveSync(); setSyncStatus('off'); state.ui.syncPromptDone = true; save(); updateSyncUI()"); shot('04-after-auth')
def phone():
    sh('appops set %s GET_USAGE_STATS allow' % P)
    sh('am start -a android.settings.SETTINGS'); time.sleep(20); start(); time.sleep(4); start()
    r = ev("(() => { const d = phDay(midnight(now())); return d.apps.map(a => [a.name, a.list.length, Math.round(a.ms / 1000)]); })()"); print('PHONE', r); ok('phone tracking sees Settings', isinstance(r, list) and any(x[0] == 'Settings' and 12 <= x[2] <= 40 for x in r), r)
    ev("doShortcut('phone')"); time.sleep(2); shot('05-phone'); ok('app icons load', ev("Array.from(document.querySelectorAll('.ph-ic')).slice(0, 3).every(i => i.naturalWidth > 0)") is True)
def files():
    ev('actions.pexport()'); time.sleep(2); l = sh('ls -la /sdcard/Download'); ok('backup saved in Downloads', 'taskstack-backup' in l, l)
def keyboard():
    sh('settings put secure show_ime_with_hard_keyboard 1')
    start('-a taskstack.do.add'); time.sleep(3); shot('06-add'); ok('add shortcut opens the keyboard', 'mInputShown=true' in sh('dumpsys input_method'), sh('dumpsys input_method | grep -i shown')); sh('input text badminton%stomorrow'); time.sleep(1); shot('06-typed'); sh('input keyevent 66'); time.sleep(1.5)
    ok('task added by typing', ev("liveTasks().some(t => t.title === 'badminton' && t.due)") is True, ev("liveTasks().map(t => t.title)")); sh('input keyevent 4'); time.sleep(1)
def share():
    sh("am start -n %s/.MainActivity -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'Read-this https://example.com/a'" % P); time.sleep(3); shot('07-share'); ok('share makes a task', ev("sheetTask() && sheetTask().title") == 'Read-this', ev("sheetTask() && [sheetTask().title, sheetTask().notes]")); sh('input keyevent 4'); time.sleep(1.5); ok('back closes the sheet', ev('sheetCtx') is None and P in front(), front())
def remind():
    ev("""(() => { const t = newTask('Call the lab', 1, { due: now() + 45000, hasTime: true }); t.reminders = [{ id: 'z', type: 'abs', at: now() + 45000 }]; state.tasks.push(t); window.__id = t.id; localStorage.__id = t.id; save(); renderAll(); })()"""); time.sleep(2)
    print('ALARM', sh('dumpsys alarm | grep -A3 taskstack | head -12'))
    sh('input keyevent 3'); time.sleep(3); sh('am kill ' + P); time.sleep(1); print('PID after kill', sh('pidof ' + P)); time.sleep(48); sh('cmd statusbar expand-notifications'); time.sleep(2.5); shot('08-reminder')
    x = ui(); ok('reminder rang while closed', 'Call the lab' in x); tap('^Done$|^DONE$'); time.sleep(2); sh('cmd statusbar collapse'); start(); time.sleep(2); ok('Done on the notification ticks the task', ev('findTask(localStorage.__id).done') is True, ev('findTask(localStorage.__id)'))
def focus():
    ev("showView('focus'); startPause()"); time.sleep(2); sh('input keyevent 3'); time.sleep(2); sh('cmd statusbar expand-notifications'); time.sleep(2.5); shot('09-focus'); ok('focus countdown notification', 'Focusing' in sh('dumpsys notification --noredact')); sh('cmd statusbar collapse'); start(); ev('startPause()')
    ok('page knows it is on screen', ev('document.visibilityState') == 'visible')
def seek(i):
    for k in range(7):
        x = ui(); p = find(i, x)
        if p: return p
        sh('input swipe %s 1200 %s 1200 250' % (('150', '950') if k < 3 else ('950', '150'))); time.sleep(2)
def pin(w):
    if P not in front(): start()
    ev("APP.addWidget('%s')" % w); time.sleep(4); r = tap('Add to home screen|Add automatically|ADD AUTOMATICALLY', 3); print('PIN', w, r)
def widgets():
    for w in ['day', 'tasks', 'now', 'year', 'habits']: pin(w)
    sh('input keyevent 3'); time.sleep(3); shot('11-home')
    p = seek('m4'); shot('12-day'); p and sh('input tap %d %d' % p); time.sleep(3); shot('13-mood'); ok('mood tapped on the widget', p is not None)
    tap('a3', 3); tap('a0', 3); shot('14-acts'); start(); time.sleep(2); e = ev("dayEntry(dayKey(now() - 4 * HOUR))"); ok('widget taps reach the page', isinstance(e, dict) and e.get('mood') == 4 and len(e.get('did', [])) == 2, e)
    before = ev("liveTasks().filter(t => !t.done).length"); sh('input keyevent 3'); time.sleep(3); p = seek('tick'); shot('15-tasks'); p and sh('input tap %d %d' % p); time.sleep(3); shot('15-ticked'); ok('task ticked on the widget without opening the app', p is not None and P not in front(), (p, front())); start(); time.sleep(2); ok('tick reaches the page', ev("liveTasks().filter(t => !t.done).length") == before - 1, before)
    sh('input keyevent 3'); time.sleep(3); p = seek('n1'); p and sh('input tap %d %d' % p); time.sleep(3); shot('19-now'); ok('now widget started', p is not None and 'Being logged in ColorTracker' in sh('dumpsys notification --noredact')); time.sleep(125)
    sh('cmd statusbar expand-notifications'); time.sleep(2); shot('20-now-note'); sh('cmd statusbar collapse'); time.sleep(1); p = seek('n5'); p and sh('input tap %d %d' % p); time.sleep(2); shot('21-now2'); sh('input tap 909 294'); time.sleep(2)
    ok('stop clears the notification', 'Being logged in ColorTracker' not in sh('dumpsys notification --noredact')); start(); time.sleep(2); r = ev("liveRanges().filter(r => r.updatedAt > now() - 5 * MIN).map(r => [catName(r.cat), Math.round((r.end - r.start) / 1000)])"); ok('the activity was logged', isinstance(r, list) and any(x[0] == 'Work / Study' and x[1] >= 60 for x in r), r)
    sh('input keyevent 3'); time.sleep(2); seek('grid'); shot('22-year'); start()
def health():
    print('HC', ev('appInfo.health')); 
    if ev('appInfo.health') != 'ok': return
    ev('actions.hcconnect()'); time.sleep(5); shot('23-health-ask'); sh('input keyevent 4'); time.sleep(2)
    for x in ['READ_SLEEP', 'READ_EXERCISE', 'READ_STEPS', 'WRITE_SLEEP', 'WRITE_EXERCISE']: print(x, adb('shell', 'pm grant %s android.permission.health.%s 2>&1' % (P, x)).strip())
    sh('am start -W -n %s/.FakeWatch' % P); time.sleep(5); start(); ev('APP.health(14)'); time.sleep(4); shot('24-health')
    r = ev("liveRanges().filter(r => r.updatedAt > now() - 2 * MIN).map(r => [catName(r.cat), Math.round((r.end - r.start) / MIN), r.note || ''])"); ok('watch sleep and badminton painted', isinstance(r, list) and any(x[0] == 'Sleep' for x in r) and any(x[2] == 'Badminton' for x in r), r); ev("setCtPage('paint'); showView('colortracker')"); time.sleep(2); shot('25-ct')
def habits():
    n = ev("liveHabits().filter(h => isOn(h, dayKey())).length"); sh('input keyevent 3'); time.sleep(3); x = ui(); p = None
    for k in range(8):
        m = re.search('Habits', ui()) and find('n2')
        if m: p = m; break
        sh('input swipe %s 1200 %s 1200 250' % (('150', '950') if k < 4 else ('950', '150'))); time.sleep(2)
    shot('26-habits'); p and sh('input tap %d %d' % p); time.sleep(3); shot('26-habits2'); start(); time.sleep(2); ok('habit ticked on the widget', p is not None and abs(ev("liveHabits().filter(h => isOn(h, dayKey())).length") - n) == 1, (p, n))
def ask():
    ev("(() => { const d = new Date(); state.days = state.days.filter(x => x.id !== dayKey()); save(); appPush(); APP.askAt(d.getHours() * 60 + d.getMinutes() + 1); })()"); time.sleep(1); sh('input keyevent 3'); time.sleep(75); sh('cmd statusbar expand-notifications'); time.sleep(3); shot('27-ask'); x = sh('dumpsys notification --noredact'); ok('evening question shown', 'How was today?' in x)
    p = find('m5'); p and sh('input tap %d %d' % p); time.sleep(3); shot('28-asked'); sh('cmd statusbar collapse'); start(); time.sleep(2); ok('rated from the notification', p is not None and ev("(dayEntry(dayKey()) || {}).mood") == 5, (p, ev("dayEntry(dayKey())")))
def update():
    print('WEB', ev('appInfo.web'), sh('ls /data/data/%s/files 2>/dev/null; run-as %s ls files' % (P, P)))
    v = ev("fetch('https://utkarshup49.github.io/TaskStack/sw.js?x=' + Date.now(), { mode: 'no-cors' }).then(() => 'net').catch(e => 'x' + e)"); w = sh('run-as %s ls files' % P)
    ok('newer pages were downloaded', 'web-37' in w, w); sh('am force-stop ' + P); start(); time.sleep(3); ok('and are used after a restart', ev('appInfo.web') == 37 and ev('IN_APP && appReady') is True, ev('appInfo'))
def handover():
    sh("echo 'chrome --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line"); sh('am set-debug-app --persistent com.android.chrome'); sh('am force-stop com.android.chrome')
    ev("sync = {}; sync.nonce = 'appcHAND'; saveSync()")
    sh("am start -a android.intent.action.VIEW -p com.android.chrome -d 'https://utkarshup49.github.io/TaskStack/#state=appcHAND&access_token=T9&expires_in=3600&scope=email%20https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive.file'"); time.sleep(9); shot('29-handover'); auto = P in front()
    if not auto: tap('Back to TaskStack', 3); shot('30-back')
    s = ev('sync'); print('HANDOVER auto' if auto else 'HANDOVER needed a tap', front()); ok('real Chrome hands the sign-in back', isinstance(s, dict) and s.get('signedIn') is True, s); ev("sync = {}; saveSync(); setSyncStatus('off')")
def dark():
    sh('cmd uimode night yes'); time.sleep(7); shot('16-dark'); ok('follows dark mode', ev('isDark()') is True); sh('input keyevent 3'); time.sleep(4); shot('17-dark-home'); sh('cmd uimode night no'); time.sleep(3); start()
def offline():
    sh('svc wifi disable; svc data disable'); time.sleep(2); sh('am force-stop ' + P); t = time.time(); start(); time.sleep(2); shot('18-offline'); ok('starts offline with data', ev("liveTasks().length > 3 && document.fonts.check('600 16px \"IBM Plex Sans\"')") is True); print('START', sh('am force-stop %s; am start -W -n %s/.MainActivity | grep Total' % (P, P))); sh('svc wifi enable; svc data enable')
def back():
    time.sleep(2); ev("showView('tasks')"); sh('input keyevent 4'); time.sleep(2); ok('back on the first page leaves the app', P not in front(), front())
def lost():
    ev("(() => { const t = newTask('Tick me fast', 1, { due: midnight(now()) }); state.tasks.push(t); save(); })()"); time.sleep(8)
    for i in range(3):
        ev("(() => { const t = liveTasks().find(t => t.title === 'Tick me fast'); t.notes = 'v%d'; t.updatedAt = now(); save(); })()" % i); sh('input keyevent 3'); time.sleep(.6); sh('am force-stop ' + P); time.sleep(1); start(); time.sleep(3); ok('kept after a quick close %d' % i, ev("liveTasks().find(t => t.title === 'Tick me fast').notes") == 'v%d' % i, ev("liveTasks().map(t => [t.title, t.notes]).slice(-2)"))
    ev("sync = {}; sync.nonce = 'appcLOST'; saveSync(); appStamp(); appKeep()"); sh('am force-stop ' + P); time.sleep(1)
    sh("am start -a android.intent.action.VIEW -d 'taskstack://auth?state=appcLOST&access_token=T1&expires_in=3600&scope=email%20https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive.file'"); time.sleep(5); s = ev('sync'); ok('sign-in survives the app being closed', isinstance(s, dict) and s.get('signedIn') is True, s); ev("sync = {}; saveSync(); setSyncStatus('off'); appStamp(); appKeep()")
time.sleep(5)
for n, f in [('lost', lost), ('handover', handover), ('files', files), ('keyboard', keyboard), ('remind', remind), ('back', back)]: step(n, f)
print('FAILED:', [r for r in res if r.startswith('FAIL')] or 'none')
