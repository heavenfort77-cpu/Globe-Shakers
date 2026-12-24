# b105 New Year's fireworks on the page: a light on every landing spot still to come and a rocket in the air for it, a burst where one
# has landed, all gone at rest, three draws, off with setpiece=0, not on other globes, no page errors.
# Usage: python3 -I tests/works_page_test.py (server on 8765)
import sys
from playwright.sync_api import sync_playwright
bad = []; n = 0
def check(name, ok, d=''):
    global n; n += 1; print(('PASS ' if ok else 'FAIL ') + name + (f'  [{d}]' if d != '' else ''), flush=True)
    if not ok: bad.append(name)
U = 'http://127.0.0.1:8765/race.html?driver=santa&vehicle=sleigh&seed=5&hints=0&teach=0&tier=lock&film=0&auto=1'
W = "() => { const S = window.__S = { warn: 0, warnOk: 0, burst: 0, burstOk: 0, sides: {}, rest: 0, restOk: 0, low: 9 }; const f = () => { const x = window.__race.works(); if (x && window.__race.state().t > 0) { if (x.ph === 1 && x.t < 1) { S.warn++; S.sides[x.side] = 1; if (x.shown && x.lit === 3 && x.flying === 3) S.warnOk++; S.low = Math.min(S.low, x.op); } if (x.ph === 2) { S.burst++; if (x.shown && x.lit === 3 - x.down && x.flying === 3 - x.down && x.burning >= 1) S.burstOk++; } if (x.ph === 0) { S.rest++; if (!x.shown && !x.lit && !x.burning) S.restOk++; } } requestAnimationFrame(f); }; f(); }"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    pg = b.new_page(viewport={'width': 400, 'height': 200}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    # b113: the rockets wait for the player now, so the second salvo can come as late as the last lap: watch the whole race
    pg.goto(U + '&track=nye', timeout=120000); pg.wait_for_function('window.__race', timeout=300000); pg.evaluate(W)
    pg.wait_for_function('(Object.keys(window.__S.sides).length === 2 && window.__race.works().ph === 0) || window.__race.motion().plap >= 3 || window.__race.state().t > 120', timeout=1500000, polling=200); S = pg.evaluate('window.__S'); x = pg.evaluate('window.__race.works()')
    check('three lights and three rockets in the warning', S['warn'] > 3 and S['warnOk'] == S['warn'], f"{S['warnOk']} of {S['warn']} frames"); check('the lights never go dark in the warning', S['low'] >= 0.3, round(S['low'], 2))
    check('a burst for each one down, a light for each still to come', S['burst'] > 5 and S['burstOk'] == S['burst'], f"{S['burstOk']} of {S['burst']} frames"); check('the first side changes', len(S['sides']) == 2); check('all gone at rest', S['rest'] > 5 and S['restOk'] == S['rest'], f"{S['restOk']} of {S['rest']} frames"); check('three draws at most', x['meshes'] <= 3, x['meshes'])
    check('no page errors', not errs, errs[:1]); pg.close()
    for q, name in (('&track=nye&setpiece=0', 'off with setpiece=0'), ('&track=village', 'none on another globe')):
        pg = b.new_page(viewport={'width': 400, 'height': 200}); e2 = []; pg.on('pageerror', lambda e: e2.append(str(e))); pg.goto(U + q, timeout=120000); pg.wait_for_function('window.__race && window.__race.state().t > 0', timeout=300000, polling=200); check(name, pg.evaluate('window.__race.works()') is None and not e2, e2[:1]); pg.close()
    b.close()
print(f"fireworks page: {'FAIL' if bad else 'PASS'} ({n - len(bad)} of {n})"); sys.exit(1 if bad else 0)
