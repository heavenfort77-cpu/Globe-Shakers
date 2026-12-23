# b94 (owner 2026-12-24 00:22 "the kid does not read as outside globe"): what makes him read as outside, over his first three
# tells on 3 globes (autopilot): he keeps his place on the far side of the glass while the view turns (or is drawn along only at
# KID_SHOT.spot.hold), the glass is hazed and the rim stands in front of him, he picks a gap (by the prop
# grid never more hidden than straight ahead, and clearly less over the three globes; 162 tells in node: 48% against 65%), no graphics or page error. --mutate: kidspot=0&kidglass=0 must fail.
# Usage (from game/, server on 8765): python3 -I tests/kid_outside_test.py [--mutate]
import sys, re
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv; res = []; C = []; HOLD = float(re.search(r'hold: ([0-9.]+) \},', open('race_config.js').read()).group(1))
JS = """(hold) => { const S = window.__ko = { tells: 0, moved: 0, turned: 0, k: 0, frames: 0 }; let on = false, az = 0, v0 = 0; const w = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  const f = () => { const q = __race.kidSpot(); if (q.e > 0.05) { if (!on) { on = true; S.tells++; az = q.az; v0 = q.view; } S.frames++; S.turned = Math.max(S.turned, w(q.view - v0));
      if (w(q.az - az) > 0.01 && w(q.az - q.view) < hold - 0.15) S.moved++; az = q.az; if (q.glass) S.k = Math.max(S.k, q.glass.k); } else on = false; S.q = q; requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
def check(n, ok, i=''): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + ('' if ok else f'  [{i}]'), flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for g in (['nye'] if MUT else ['village', 'nye', 'valentine']):
        pg = b.new_page(viewport={'width': 480, 'height': 183}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' and ('Shader' in m.text or 'WebGL' in m.text) else None)
        pg.goto(f'http://127.0.0.1:8765/race.html?track={g}&auto=1&seed=5&hints=0&teach=0&tier=lock&film=0' + ('&kidspot=0&kidglass=0' if MUT else ''), timeout=120000)
        pg.wait_for_function("window.__race && typeof window.__race.kidSpot === 'function'", timeout=600000); pg.evaluate(JS, HOLD)
        pg.wait_for_function("window.__ko.tells >= 3 && window.__ko.q.e === 0", timeout=1500000, polling=500); s = pg.evaluate('window.__ko'); pg.close(); print('INFO', g, s, flush=True)
        check(f'{g}: he keeps his place while the view turns', s['q']['on'] and s['moved'] == 0 and s['turned'] > 0.05, s)
        check(f'{g}: hazed glass and the rim in front of him', s['q']['glass'] and s['k'] > 0.9 and s['q']['glass']['rim'] > 0.01, s)
        check(f'{g}: his gap hides him no more than straight ahead', s['q']['n'] >= 1 and s['q']['cover'] <= s['q']['ahead'] + 1e-6, s['q']); C.append((s['q']['cover'], s['q']['ahead']))
        check(f'{g}: no graphics or page error', not errs, errs[:2])
    if not MUT: check('over the globes: at least a tenth less hidden than straight ahead', sum(c[0] for c in C) <= 0.9 * sum(c[1] for c in C), C)
    b.close()
print(f'kid outside: {sum(res)} of {len(res)} pass'); sys.exit(0 if all(res) else 1)
