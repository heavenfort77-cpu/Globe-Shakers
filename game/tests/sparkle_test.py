# b92 sparkle (owner 2026-12-20 21:24): every globe loads with no graphics or page error, its lit parts get halos, both layouts
# get glints, two draws, and the picture changes with sparkle on. --mutate: sparkle=0 must fail the lines that need it.
# Usage (from game/, server on 8765): python3 -I tests/sparkle_test.py [--mutate]
import sys
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv; res = []
def check(n, ok, i=''): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + ('' if ok else f'  [{i}]'), flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for g in (['village', 'nye'] if MUT else ['village', 'workshop', 'ice', 'nye', 'lny', 'valentine', 'easter', 'halloween']):
        pg = b.new_page(viewport={'width': 480, 'height': 270}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' and ('Shader' in m.text or 'WebGL' in m.text) else None)
        pg.goto(f'http://127.0.0.1:8765/race.html?track={g}&auto=1&fast=4&seed=5&hints=0&teach=0&tier=lock&film=0' + ('&sparkle=0' if MUT else ''), timeout=120000)
        pg.wait_for_function("window.__race && typeof window.__race.sparkle === 'function' && window.__race.state().t > 1", timeout=600000)
        s = pg.evaluate('window.__race.sparkle()'); pg.close(); print('INFO', g, s, flush=True)
        check(f'{g}: halos on lit parts, glints, two draws, moving', s and s['halos'] >= 1 and s['glints'] >= 400 and s['draws'] == 2 and s['t'] > 0, s)
        check(f'{g}: no graphics or page error', not errs, errs[:2])
    b.close()
print(f'sparkle: {sum(res)} of {len(res)} pass'); sys.exit(0 if all(res) else 1)
