# b103 the toy train on the page: the drawn train follows the sim's, its lamps flash in the warning, it goes home, six draws, off with setpiece=0, not on other globes, no page errors. Usage: python3 -I tests/train_page_test.py (server on 8765)
import sys
from playwright.sync_api import sync_playwright
bad = []; n = 0
def check(name, ok, d=''):
    global n; n += 1; print(('PASS ' if ok else 'FAIL ') + name + (f'  [{d}]' if d != '' else ''), flush=True)
    if not ok: bad.append(name)
U = 'http://127.0.0.1:8765/race.html?driver=santa&vehicle=sleigh&seed=5&hints=0&teach=0&tier=lock&film=0&auto=1'
W = "() => { const S = window.__S = { lit: {}, max: 0, gap: 0, home: false, out: false }; const f = () => { const x = window.__race.train(); if (x) { if (x.ph === 1) S.lit[x.lit] = 1; S.max = Math.max(S.max, x.shown); S.gap = Math.max(S.gap, Math.abs(x.shown - x.off)); if (x.shown > 0.03) S.out = true; if (S.out && x.ph === 0 && x.shown === 0 && x.lit === 2) S.home = true; } requestAnimationFrame(f); }; f(); }"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    pg = b.new_page(viewport={'width': 400, 'height': 200}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(U + '&track=village', timeout=120000); pg.wait_for_function('window.__race', timeout=300000); pg.evaluate(W)
    pg.wait_for_function('window.__S.home || window.__race.state().t > 40', timeout=900000, polling=200); S = pg.evaluate('window.__S'); T = pg.evaluate('window.__race.train()')
    # b117 (owner: "the lane is not wide"): it rolls out 34 mm of the way (TRAIN reach 0.034; it was 0.054)
    check('it rolls out over the road', S['max'] > 0.0335, round(S['max'], 4)); check('drawn where the sim has it', S['gap'] < 0.004, round(S['gap'], 4)); check('both lamps flash in the warning', len(S['lit']) >= 2, S['lit']); check('it goes home, lamps off', S['home']); check('six draws at most', T and T['meshes'] <= 6, T and T['meshes'])
    check('no page errors', not errs, errs[:1]); pg.close()
    for q, name in (('&track=village&setpiece=0', 'off with setpiece=0'), ('&track=ice', 'none on another globe')):
        pg = b.new_page(viewport={'width': 400, 'height': 200}); e2 = []; pg.on('pageerror', lambda e: e2.append(str(e))); pg.goto(U + q, timeout=120000); pg.wait_for_function('window.__race && window.__race.state().t > 0', timeout=300000, polling=200); check(name, pg.evaluate('window.__race.train()') is None and not e2, e2[:1]); pg.close()
    b.close()
print(f"train page: {'FAIL' if bad else 'PASS'} ({n - len(bad)} of {n})"); sys.exit(1 if bad else 0)
