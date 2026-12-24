# b110 Valentine's chocolate puddles on the page: drawn exactly while they are up, chocolate on the screen after a splash and gone
# again, never catching a touch, three draws, off with setpiece=0, not on other globes, no page errors.
# Usage: python3 -I tests/puddles_page_test.py (server on 8765)
import sys
from playwright.sync_api import sync_playwright
bad = []; n = 0
def check(name, ok, d=''):
    global n; n += 1; print(('PASS ' if ok else 'FAIL ') + name + (f'  [{d}]' if d != '' else ''), flush=True)
    if not ok: bad.append(name)
U = 'http://127.0.0.1:8765/race.html?driver=santa&vehicle=sleigh&seed=5&hints=0&teach=0&tier=lock&film=0&auto=1'
W = """() => { const S = window.__S = { n: 0, ok: 0, up: 0, down: 0 }; const f = () => { const x = window.__race.puddles(), s = window.__race.state(); if (x && s.t > 0) { S.n++; if (x.shown === x.up > 0) S.ok++; if (x.up === 1) S.up++; if (x.up === 0) S.down++; } requestAnimationFrame(f); }; f(); }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    pg = b.new_page(viewport={'width': 400, 'height': 200}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(U + '&track=valentine', timeout=120000); pg.wait_for_function('window.__race', timeout=300000); pg.evaluate(W)
    pg.wait_for_function('(window.__S.up > 10 && window.__S.down > 5) || window.__race.state().t > 60', timeout=900000, polling=200); S = pg.evaluate('window.__S'); x = pg.evaluate('window.__race.puddles()')
    check('drawn exactly while they are up', S['up'] > 10 and S['down'] > 5 and S['ok'] == S['n'], f"{S['ok']} of {S['n']} frames"); check('three draws at most', x['meshes'] <= 3, x['meshes'])
    check('the chocolate on the screen never catches a touch', pg.evaluate("getComputedStyle(document.getElementById('splat')).pointerEvents") == 'none'); pg.evaluate('window.__race.splat()'); pg.wait_for_function('window.__race.puddles().splat > 0.5', timeout=60000); check('a splash puts chocolate on the screen', True); pg.wait_for_function('window.__race.puddles().splat === 0', timeout=300000); check('and it runs off again', pg.evaluate("document.getElementById('splat').style.opacity") == '0')
    check('no page errors', not errs, errs[:1]); pg.close()
    for q, name in (('&track=valentine&setpiece=0', 'off with setpiece=0'), ('&track=village', 'none on another globe')):
        pg = b.new_page(viewport={'width': 400, 'height': 200}); e2 = []; pg.on('pageerror', lambda e: e2.append(str(e))); pg.goto(U + q, timeout=120000); pg.wait_for_function('window.__race && window.__race.state().t > 0', timeout=300000, polling=200); check(name, pg.evaluate('window.__race.puddles()') is None and not e2, e2[:1]); pg.close()
    b.close()
print(f"puddles page: {'FAIL' if bad else 'PASS'} ({n - len(bad)} of {n})"); sys.exit(1 if bad else 0)
