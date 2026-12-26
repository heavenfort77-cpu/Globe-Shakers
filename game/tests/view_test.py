# b120 (owner 2026-12-26 11:30, the playtest review's list): the race view. The player's kart is big enough, the road keeps its own colour where
# the Kid watches, a rival in the way dissolves, the race starts outside the globe, the giant things and the glass are there, the top label is
# empty when idle. Server on 8765 (from game/). Usage: python3 -I tests/view_test.py [--mutate]
import sys, io
import numpy as np, cv2
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv; ok = []
def check(n, c, d=''): ok.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (f'  [{d}]' if d != '' else ''), flush=True)
src = open('race.js').read(); a = 'window.__race = {'; assert src.count(a) == 1
src = src.replace(a, 'window.__cam = camera; window.__R = race; window.__SEE = SEE; window.__things = roomThings; window.__glow = () => kidGlow; window.__karts = () => kartObjs;\n' + a)
cfg = open('race_config.js').read()
if MUT:
    for x, y in (('  camBack: 0.026,', '  camBack: 0.04,'), ('middle: 0.1, arrows: 0.22', 'middle: 0.9, arrows: 0.1'), ('seeThrough: { on: true', 'seeThrough: { on: false'), ('export const DIVE = { on: true', 'export const DIVE = { on: false')): assert cfg.count(x) == 1, x; cfg = cfg.replace(x, y)
mk = lambda body: (lambda r: r.fulfill(body=body, content_type='text/javascript'))
U = 'http://127.0.0.1:8765/race.html?driver=santa&vehicle=sleigh&seed=5&hints=0&teach=0&tier=lock&film=0&auto=1'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio']); err = []
    for g in ('nye', 'halloween'):
        pg = b.new_context(viewport={'width': 480, 'height': 270}).new_page(); pg.on('pageerror', lambda e: err.append(str(e)[:200])); pg.route('**/race.js*', mk(src)); pg.route('**/race_config.js*', mk(cfg))
        pg.goto(U + f'&track={g}&stopat=-2.95', timeout=120000); pg.wait_for_function('window.__race && window.__race.state && window.__cam', timeout=300000); pg.wait_for_timeout(1200)
        d0 = pg.evaluate('Math.hypot(__cam.position.x, __cam.position.y, __cam.position.z)'); check(f'{g}: the race starts outside the globe', d0 > 0.6, f'{d0:.2f} from the middle (glass at 0.28)')
        check(f'{g}: the giant things stand in the room', pg.evaluate('!!(__things && __things.items.length === 5 && __things.items.every((o) => o.m.visible && o.m.parent))'))
        pg.evaluate("""() => { const S = window.__S = { w: [], see: 0, n: 0, label: 0, dash: 0, g: 0 }, tan = Math.tan; const f = () => { const k = __R.karts[__R.player];
          if (__R.phase === 'race' && __R.t > 4) { S.n++; if (__SEE.uYou.value.z > 0.005) S.see++; const t = document.getElementById('item').textContent; if (t === '-') S.dash++; if (t === '') S.label++;
            if (!k.hop && !k.fl.m && !__R.route.ceiling) { const c = __cam.position, d = Math.hypot(k.p[0] - c.x, k.p[1] - c.y, k.p[2] - c.z); S.w.push(100 * 0.0046 / (2 * d * tan(__cam.fov * Math.PI / 360) * 16 / 9)); } }
          requestAnimationFrame(f); }; requestAnimationFrame(f); }""")
        pg.evaluate('__race.stopAt(-1.2)'); pg.wait_for_function('__R.t >= -1.25', timeout=120000, polling=100); pg.wait_for_timeout(400)
        d1 = pg.evaluate('(() => { const k = __R.karts[__R.player].p, c = __cam.position; return Math.hypot(k[0] - c.x, k[1] - c.y, k[2] - c.z); })()'); check(f'{g}: it is over your kart well before GO', d1 < 0.03, f'{d1 * 1000:.0f} mm away at -1.2 s')
        pg.evaluate('__race.stopAt(1e9)'); pg.wait_for_function('__R.t > 24', timeout=400000, polling=500); S = pg.evaluate('__S'); m = float(np.median(S['w']))
        check(f'{g}: your kart is at least 5% of a 16:9 screen (middle value)', m >= 5.0, f'{m:.1f}% over {len(S["w"])} frames')
        check(f'{g}: rivals in the way dissolve all race long', S['n'] > 30 and S['see'] >= 0.95 * S['n'], f"{S['see']} of {S['n']} frames"); check(f'{g}: no dash in the top label', S['dash'] == 0 and S['label'] > 0, f"{S['label']} empty")
        L = pg.evaluate('''__R.karts.map((k, i) => { const o = window.__karts()[i]; const u = o.g.userData; return i === __R.player ? null : { far: o.far, n: u.near.every((m) => m.visible === !o.far) && u.far.every((m) => m.visible === !!o.far), r: u.far.reduce((a, m) => a + m.geometry.index.count, 0) / u.near.reduce((a, m) => a + m.geometry.index.count, 0) }; }).filter(Boolean)''')
        check(f'{g}: b121 each rival shows one version, the far one at most half the triangles', len(L) == 7 and all(q['n'] and q['r'] <= 0.5 for q in L), f"{sum(bool(q['far']) for q in L)} of 7 far; shares {[round(q['r'], 2) for q in L]}")
        pg.close()
    # the watched road keeps its colour: the same moment with and without the Kid's gold strip
    shots = []
    for q in ('', '&kidplay=0'):
        pg = b.new_context(viewport={'width': 480, 'height': 270}).new_page(); pg.route('**/race.js*', mk(src)); pg.route('**/race_config.js*', mk(cfg)); pg.goto(U + '&track=halloween&dive=0' + q, timeout=120000)
        pg.wait_for_function('window.__race && window.__R && __R.t > 0.5', timeout=300000, polling=100)
        if not q: pg.wait_for_function('window.__glow && __glow() && __glow().info().amount > 0.95', timeout=200000, polling=50)
        pg.wait_for_timeout(200); im = cv2.imdecode(np.frombuffer(pg.screenshot(), np.uint8), 1); shots.append(im); pg.close()
    hs = [cv2.cvtColor(i[215:262, 150:330], cv2.COLOR_BGR2HSV) for i in shots]; pur = [float(((h[..., 0] > 125) & (h[..., 0] < 170)).mean()) for h in hs]
    check('halloween: the road stays purple where the Kid watches', pur[0] > 0.5, f'{pur[0]:.0%} of the road ahead (without the strip {pur[1]:.0%})'); check('no page errors', not err, '; '.join(err)); b.close()
n = sum(ok); print(f"view{' mutation' if MUT else ''}: {'PASS' if n == len(ok) else 'FAIL'} ({n} of {len(ok)})"); sys.exit((0 if n < len(ok) - 3 else 1) if MUT else (0 if n == len(ok) else 1))
