# b110 Easter's giant eggs on the page: two up in the warning, one drawn for each still rolling, none at rest, three draws, off with
# setpiece=0, not on other globes, no page errors. Usage: python3 -I tests/eggs_page_test.py (server on 8765)
import sys
from playwright.sync_api import sync_playwright
bad = []; n = 0
def check(name, ok, d=''):
    global n; n += 1; print(('PASS ' if ok else 'FAIL ') + name + (f'  [{d}]' if d != '' else ''), flush=True)
    if not ok: bad.append(name)
U = 'http://127.0.0.1:8765/race.html?driver=santa&vehicle=sleigh&seed=5&hints=0&teach=0&tier=lock&film=0&auto=1'
W = """() => { const S = window.__S = { warn: 0, warnOk: 0, roll: 0, rollOk: 0, rest: 0, restOk: 0, runs: 0, last: 0 }; const f = () => { const x = window.__race.eggs(), s = window.__race.state(); if (x && s.t > 0) { if (x.ph !== S.last) { if (S.last === 2) S.runs++; S.last = x.ph; } const left = x.gone.filter((g, i) => !g && x.out[i] >= 0).length; if (x.ph === 1) { S.warn++; if (x.drawn === 1) S.warnOk++; } if (x.ph === 2 && !s.shake) { S.roll++; if (x.drawn === left) S.rollOk++; } if (x.ph === 0) { S.rest++; if (!x.drawn) S.restOk++; } } requestAnimationFrame(f); }; f(); }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    pg = b.new_page(viewport={'width': 400, 'height': 200}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(U + '&track=easter', timeout=120000); pg.wait_for_function('window.__race', timeout=300000); pg.evaluate(W)
    pg.wait_for_function('window.__S.runs >= 1 || window.__race.state().t > 90', timeout=900000, polling=200); S = pg.evaluate('window.__S'); x = pg.evaluate('window.__race.eggs()')
    check('the egg (b117: one) stands at the top in the warning', S['warn'] > 3 and S['warnOk'] == S['warn'], f"{S['warnOk']} of {S['warn']} frames"); check('every egg still rolling is drawn', S['roll'] > 5 and S['rollOk'] == S['roll'], f"{S['rollOk']} of {S['roll']} frames"); check('none at rest', S['rest'] > 5 and S['restOk'] == S['rest'], f"{S['restOk']} of {S['rest']} frames"); check('three draws at most', x['meshes'] <= 3, x['meshes'])
    check('no page errors', not errs, errs[:1]); pg.close()
    for q, name in (('&track=easter&setpiece=0', 'off with setpiece=0'), ('&track=village', 'none on another globe')):
        pg = b.new_page(viewport={'width': 400, 'height': 200}); e2 = []; pg.on('pageerror', lambda e: e2.append(str(e))); pg.goto(U + q, timeout=120000); pg.wait_for_function('window.__race && window.__race.state().t > 0', timeout=300000, polling=200); check(name, pg.evaluate('window.__race.eggs()') is None and not e2, e2[:1]); pg.close()
    b.close()
print(f"eggs page: {'FAIL' if bad else 'PASS'} ({n - len(bad)} of {n})"); sys.exit(1 if bad else 0)
