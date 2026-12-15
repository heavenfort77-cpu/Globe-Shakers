# b75e start view check (owner 2026-12-15 09:40 "cant tell where the rider is at start line"; 09:43 "start the race with
# camera with where you are, chase to be slow"). Phone (800 x 305), every globe, two grid slots, countdown held at -1.5 s:
# no kart stands between the camera and the player's kart (closer to the camera and within 20 degrees of the line to the
# player's kart: the cause was the camera sitting among the karts lined up behind) and the YOU marker shows; it still
# shows 1 s after GO and is gone by 5 s.
# Control (--control): with the start camera set to the normal chase distance the in-between lines must FAIL.
# Usage (from game/, server on 8765): python3 -I tests/start_view_test.py [--control]
import sys, math
from playwright.sync_api import sync_playwright
CONTROL = '--control' in sys.argv
GLOBES = ['village', 'workshop', 'easter', 'lny', 'valentine', 'nye', 'halloween', 'ice']
res = []
def check(name, ok, detail=''): res.append((bool(ok), name + ('' if ok else ': ' + detail))); print(('PASS ' if ok else 'FAIL ') + res[-1][1], flush=True)
# the control: race_config served with startCam equal to the normal chase (camBack 0.032, camUp 0.011)
def control(route):
    r = route.fetch(); body = r.text().replace('startCam: { back: 0.013, up: 0.015,', 'startCam: { back: 0.032, up: 0.011,')
    route.fulfill(response=r, body=body)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for g in GLOBES:
        for seed in (5, 23):
            ctx = b.new_context(viewport={'width': 800, 'height': 305}, has_touch=True, is_mobile=True); pg = ctx.new_page(); errs = []
            if CONTROL: pg.route('**/race_config.js', control)
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(f'http://127.0.0.1:8765/race.html?track={g}&seed={seed}&hints=0&teach=0&tier=lock&film=0&stopat=-1.5')
            pg.wait_for_function('window.__race && __race.state().t >= -1.6', timeout=300000, polling=200); pg.wait_for_timeout(600)
            s = pg.evaluate('__race.start()'); c = s['cam']
            me = s['karts'][s['me']]; dm = math.dist(c, me); u = [(me[i] - c[i]) / dm for i in range(3)]
            between = []
            for i, k in enumerate(s['karts']):
                if i == s['me']: continue
                dk = math.dist(c, k); cosa = sum((k[j] - c[j]) * u[j] for j in range(3)) / dk
                if dk < dm and cosa > math.cos(math.radians(20)): between.append(f'kart {i} at {dk:.4f} ({math.degrees(math.acos(min(1, cosa))):.0f} deg)')
            check(f'{g} seed {seed}: at the start no kart stands between the camera and the player, YOU marker on', not between and s['you'] and not errs,
                  f"player at {dm:.4f}; in between: {between}; marker {s['you']}; errors {errs[:1]}")
            if g == 'village' and seed == 5 and not CONTROL:
                pg.evaluate('__race.stopAt(1.0)'); pg.wait_for_function('__race.state().t >= 0.99', timeout=120000, polling=200); pg.wait_for_timeout(400)
                s1 = pg.evaluate('__race.start()')
                pg.evaluate('__race.stopAt(5.0)'); pg.wait_for_function('__race.state().t >= 4.99', timeout=120000, polling=200); pg.wait_for_timeout(400)
                s5 = pg.evaluate('__race.start()')
                check('village: YOU marker still shows 1 s after GO, gone by 5 s', s1['you'] and not s5['you'], f'marker {s1["you"]} {s5["you"]}')
            ctx.close()
    b.close()
n = sum(r[0] for r in res)
if CONTROL:
    caught = sum(1 for r in res if not r[0]); print(f'start view control: {"PASS" if caught > 0 else "FAIL"} ({caught} of {len(res)} fail with the old camera)'); sys.exit(0 if caught else 1)
print(f'start view: {"PASS" if n == len(res) else "FAIL"} ({n} of {len(res)})'); sys.exit(0 if n == len(res) else 1)
