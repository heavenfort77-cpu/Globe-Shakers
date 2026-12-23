# b97c the drop from a Globe Shake must not make a player dizzy: how fast the view turns, in degrees a second of race time,
# from the first to the last frame of the player's drop (look direction and roll apart). Cause it guards: b97b's drop camera
# had an up of its own and snapped round at 1221 deg/s (normal racing on village: 129 at most).
# --mutate: the drop view swings in and out at once (dropIn, dropOut 0.02 s): the check must see it.
# Usage: python3 -I tests/drop_view_test.py [globes] [--mutate]   (server on 8765 from game/)
import math, os, sys
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv; A = [a for a in sys.argv[1:] if a != '--mutate']
GLOBES = A[0].split(',') if A else ['village', 'workshop', 'ice', 'nye', 'lny', 'valentine', 'easter', 'halloween']
LIMIT = 350
# b98: the race up to the landing, ring rides and take-off included (nye: 1575 when a ride set off to the side, now 515)
REST = 650
G = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
src = open(os.path.join(G, 'race.js')).read(); cfg = open(os.path.join(G, 'race_config.js')).read()
# the page under test is the real race.js plus one logging line after the race camera is aimed
AT = '    camera.up.copy(camUp); camera.lookAt(camLook);'
assert src.count(AT) == 1, 'camera line moved: update AT'
src = src.replace(AT, AT + "\n    { const L = window.__dv || (window.__dv = []), p = race.karts[race.player]; camera.updateMatrixWorld(); const e = camera.matrixWorld.elements; L.push([race.t, p.fl.m, -e[8], -e[9], -e[10], e[4], e[5], e[6]]); }")
if MUT:
    import re
    cfg, n = re.subn(r'  (dropIn|dropOut): [0-9.]+,', r'  \1: 0.02,', cfg); assert n == 2, n
def ang(u, v): return math.degrees(math.acos(max(-1, min(1, sum(x * y for x, y in zip(u, v))))))
bad = 0; seen = 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for g in GLOBES:
        pg = b.new_page(viewport={'width': 400, 'height': 200}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/race.js*', lambda r: r.fulfill(body=src, content_type='text/javascript')); pg.route('**/race_config.js*', lambda r: r.fulfill(body=cfg, content_type='text/javascript'))
        pg.goto(f'http://127.0.0.1:8765/race.html?track={g}&driver=santa&vehicle=sleigh&seed=5&hints=0&teach=0&tier=lock&film=0&auto=1&shake=6', timeout=120000)
        pg.wait_for_function("(() => { const l = window.__dv; return !!l && l.some((x) => x[1] === 2) && l[l.length - 1][1] === 0; })()", timeout=600000, polling=100)
        L = pg.evaluate('window.__dv'); look = roll = 0; n = 0; rest = (0, 0)
        for q, w in zip(L, L[1:]):
            dt = w[0] - q[0]
            if w[1] == 2 and 0.005 < dt < 0.2: n += 1; look = max(look, ang(q[2:5], w[2:5]) / dt); roll = max(roll, ang(q[5:8], w[5:8]) / dt)
            elif w[0] > 3 and 0.005 < dt < 0.2: rest = max(rest, (ang(q[2:5], w[2:5]) / dt, round(w[0], 2)))
        ok = n >= 8 and max(look, roll) <= LIMIT and rest[0] <= REST and not errs; bad += not ok; seen += 1
        print(f"{'PASS' if ok else 'FAIL'} {g}: drop view turns at most {look:.0f} deg/s, rolls {roll:.0f} (limit {LIMIT}), {n} frames; rest of the race to there at most {rest[0]:.0f} at t {rest[1]} (limit {REST}) {errs[:1] if errs else ''}", flush=True); pg.close()
    b.close()
if MUT:
    print(f"drop view mutation: {'PASS (caught)' if bad else 'FAIL (not caught)'}"); sys.exit(0 if bad else 1)
print(f"drop view: {'FAIL' if bad else 'PASS'} ({seen - bad} of {seen})"); sys.exit(1 if bad else 0)
