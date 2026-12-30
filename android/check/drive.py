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


def day(n): return ev("dayKey(addDays(midnight(now()), %d))" % n)
def lab(n): return ev("(() => { const d = new Date(addDays(midnight(now()), %d)); return d.toLocaleDateString('en-US', {weekday:'short'}) + ' ' + d.getDate() + ' ' + d.toLocaleDateString('en-US', {month:'short'}); })()" % n)
def nodes(x=None):
    out = []
    for m in re.finditer(r'<node [^>]*>', x or ui()):
        n = m.group(0); g = lambda k: re.search(k + r'="([^"]*)"', n).group(1); a = list(map(int, re.findall(r'\d+', g('bounds')))); out.append((g('resource-id').split('/')[-1], g(' text'), (a[0] + a[2]) // 2, (a[1] + a[3]) // 2, a))
    return out
def hit(rid, box, wait=2.0, text=None):
    for i, t, x, y, a in nodes():
        if box[1] <= y <= box[3] and (i == rid if rid else t.replace('✓ ', '') == text): sh('input tap %d %d' % (x, y)); time.sleep(wait); return True
    return False
def val(rid, box): return next((t for i, t, x, y, a in nodes() if i == rid and box[1] <= y <= box[3]), None)
def widgets():
    ev("(() => { closeSheet(); state.ui.syncPromptDone = true; state.habits = []; ['Enough Sleep','Protein Shake','Workout','Reading','Journaling','Days'].forEach((n, i) => { const h = { id: 'h' + i, name: n, color: ['#16a34a','#2563eb','#f97316','#8b5cf6','#0891b2','#e11d62'][i], done: {}, createdAt: now() - 30 * DAY, updatedAt: now(), deleted: false }; state.habits.push(h); }); findHabit('h2').done[dayKey(addDays(midnight(now()), -1))] = { on: true, at: now() }; setDay(dayKey(addDays(midnight(now()), -2)), { mood: 4, did: ['sport'] }); save(); renderAll(); appPush(); })()")
    time.sleep(2); T, Y, B = lab(0), lab(-1), lab(-2); keyT, keyY, keyB = day(0), day(-1), day(-2); print('DAYS', T, Y, B)
    for w in ['habits', 'day']:
        ev("APP.addWidget('%s')" % w); time.sleep(4); print('PIN', w, tap('Add to home screen|Add automatically', 3)); start() if P not in front() else None
    sh('input keyevent 3'); time.sleep(3); H = D = None
    for k in range(4):
        n = nodes(); prev = [a for i, t, x, y, a in n if i == 'date']
        cells = [y for i, t, x, y, a in n if i == 'nt0']; faces = [y for i, t, x, y, a in n if i == 'm1']
        if prev and cells and faces: break
        sh('input swipe 950 1200 150 1200 250'); time.sleep(2)
    shot('w1-today'); print([(i, t) for i, t, x, y, a in n if t][:40])
    tops = sorted(y for i, t, x, y, a in n if i == 'date'); hy = max(y for y in tops if y < cells[0]); dy = max(y for y in tops if y < faces[0])
    H = (0, hy - 60, 0, hy + 420); D = (0, dy - 60, 0, dy + 330)
    ok('both widgets show today', val('date', H) == T and val('date', D) in (T, Y), (val('date', H), val('date', D), T))
    ok('habits title', val('title', H) == 'Habits · 0 of 6', val('title', H))
    hit('prev', H); shot('w2-yesterday'); ok('habits: yesterday', val('date', H) == Y and val('title', H) == 'Habits · 1 of 6', (val('date', H), val('title', H)))
    hit(None, H, text='Reading'); ok('tick yesterday', val('title', H) == 'Habits · 2 of 6', val('title', H)); shot('w3-ticked')
    hit(None, H, text='Workout'); ok('untick yesterday', val('title', H) == 'Habits · 1 of 6', val('title', H))
    hit('prev', H, .2); hit('prev', H); print('two more', val('date', H)); hit('date', H); ok('date = back to today, today untouched', val('date', H) == T and val('title', H) == 'Habits · 0 of 6', (val('date', H), val('title', H)))
    hit('next', H); ok('no future days', val('date', H) == T, val('date', H))
    base = val('date', D); hit('prev', D); 
    if base == T: hit('prev', D)
    shot('w4-day'); ok('two-tap: two days ago, saved mood', val('date', D) == B and val('title', D) in ('What did you do?', 'Saved'), (val('date', D), val('title', D)))
    hit('m2', D); hit('prev', D); shot('w5-unrated'); print('TITLE', val('title', D)); hit('m5', D)
    for k in range(20): hit('prev', H, .1)
    time.sleep(1); ok('stops after 14 days', val('date', H) == lab(-14), val('date', H)); hit('date', H)
    sh('cmd uimode night yes'); time.sleep(4); hit('prev', H); shot('w6-dark'); sh('cmd uimode night no')
    start(); time.sleep(3)
    r = ev("[isOn(findHabit('h3'), '%s'), isOn(findHabit('h2'), '%s'), isOn(findHabit('h3'), '%s'), dayEntry('%s').mood, dayEntry('%s').did.join(), (dayEntry(dayKey(addDays(midnight(now()), -3))) || {}).mood]" % (keyY, keyY, keyT, keyB, keyB)); ok('the app got it all', r == [True, False, False, 2, 'sport', 5], r)
def quiet():
    # an expired key at start-up: Chrome must not come up
    ev("sync = { signedIn: true, email: 'someone@gmail.com', token: 'X', expiresAt: 1 }; saveSync(); appKeep(); 0"); time.sleep(3); sh('am force-stop ' + P); sh('logcat -c')
    sh('am start -W -n %s/.MainActivity' % P); seen = []
    for k in range(12): seen.append(P in front()); time.sleep(.7)
    shot('q1'); l = sh('logcat -d'); ok('Chrome never opens by itself', all(seen) and 'AuthTab' not in l and not re.search(r'START u0.*(chrome|accounts\.google)', l), seen); print('QUIET', ev("[syncStatus, sync.quiet, appQuietMode, appRenewAt > 0]"), [x[-200:] for x in l.splitlines() if 'without a page' in x][:2])
    sh('input keyevent 3'); time.sleep(1); start(); time.sleep(3); ok('nor when coming back', P in front(), front())
    bad = [x for x in sh('logcat -d').splitlines() if 'FATAL' in x or 'TaskStackPage' in x]; ok('no crashes', not bad, bad[:4])
def sizes():
    for night in ['no', 'yes']:
        sh('cmd uimode night ' + night); time.sleep(2); sh('am start -W -n %s/.Sizes' % P); time.sleep(3); shot('z-' + night); sh('input keyevent 4')
    sh('cmd uimode night no')
time.sleep(4); step('widgets', widgets); step('sizes', sizes); step('quiet', quiet)
print('FAILED:', [r for r in res if r.startswith('FAIL')] or 'none')
