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


sh('logcat -c'); 
def page(): return re.sub(r'[^ -~]', '', ' '.join(re.findall(r'(?:text|content-desc)="([^"]+)"', ui())))
def smoke():
    start(); time.sleep(12); shot('90-final'); t = page() or (time.sleep(6) or page()); print('TEXT', t[:300]); ok('final APK shows the set-up sheet', 'Set up the app' in t, t[:300])
    tap('^Test$', 3); ok('test notification', 'Notifications work' in sh('dumpsys notification --noredact'))
    tap('Turn on', 4); shot('91-usage'); print('USAGE', front()); ok('usage access screen opens', 'settings' in front().lower(), front()); sh('appops set %s GET_USAGE_STATS allow' % P); sh('input keyevent 4'); time.sleep(3)
    if P not in front(): start()
    tap('^Connect$', 5); shot('92-health'); print('HEALTH', front()); ok('Health Connect opens', P not in front() or 'health' in front().lower(), front()); sh('input keyevent 4'); time.sleep(2)
    if P not in front(): start()
    time.sleep(6); sh('input swipe 500 1900 500 900 300'); time.sleep(2); p = tap('Now$', 4); shot('93-pin'); r = tap('Add to home screen|Add automatically', 3); ok('widget added from the button', r is not None, (p, r)); sh('input keyevent 3'); time.sleep(3)
    p = None
    for k in range(5):
        p = find('n1')
        if p: break
        sh('input swipe 950 1200 150 1200 250'); time.sleep(2)
    p and sh('input tap %d %d' % p); time.sleep(3); shot('94-now'); ok('now widget works', 'Being logged in ColorTracker' in sh('dumpsys notification --noredact'), p)
    start('-a taskstack.do.phone'); time.sleep(5); shot('95-phone'); t = page(); ok('phone page works', 'Hour by hour' in t or 'On the phone' in t, t[:300])
    start('-a taskstack.do.paint'); time.sleep(3); shot('96-paint')
    l = sh('logcat -d'); bad = [x for x in l.splitlines() if ('FATAL' in x or 'TaskStackPage' in x)]; ok('no crashes', not bad, bad[:4])
step('smoke', smoke); print('FAILED:', [r for r in res if r.startswith('FAIL')] or 'none')
