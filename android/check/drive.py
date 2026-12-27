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

def signin():
    sh("echo 'chrome --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line"); sh('am set-debug-app --persistent com.android.chrome'); sh('am force-stop com.android.chrome')
    print('INFO', ev('appInfo'), ev("typeof appAsked"), sh('dumpsys package com.android.chrome | grep versionName'))
    for kind in ['appt', 'appc']:
        ev("sync = {}; saveSync(); window.realSignIn = null; appInfo.authTab = %s; googleURL = (m, n) => 'https://utkarshup49.github.io/TaskStack/#state=' + n + '&access_token=T_%s&expires_in=3600&scope=' + encodeURIComponent('email ' + DRIVE_SCOPE); window.__t = []; if (!window._t0) { window._t0 = toast; toast = function (m, o) { __t.push(m); _t0(m, o); }; } 0" % ('true' if kind == 'appt' else 'false', kind))
        ev("actions.syncsignin()"); time.sleep(9); shot('s-' + kind); auto = P in front()
        if not auto: tap('Back to TaskStack', 3)
        time.sleep(4); s = ev('sync'); shot('s-%s-after' % kind); print(kind, 'AUTO' if auto else 'TAPPED', ev('__t'), s); ok('sign-in ' + kind, isinstance(s, dict) and s.get('token') == 'T_' + kind, s)
        if P not in front(): start()
time.sleep(4); step('signin', signin)
print('FAILED:', [r for r in res if r.startswith('FAIL')] or 'none')
