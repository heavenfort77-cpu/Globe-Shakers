# (b117: it waits for the player, so at most one breath a lap: up to 130 s of race for both sides)
# b104 the dragon's fire on the page: embers and glow on the side about to burn before the flames, both sides in turn, all gone at
# rest, five draws, off with setpiece=0, not on other globes, no page errors. Usage: python3 -I tests/fire_page_test.py (server on 8765)
import sys
from playwright.sync_api import sync_playwright
bad = []; n = 0
def check(name, ok, d=''):
    global n; n += 1; print(('PASS ' if ok else 'FAIL ') + name + (f'  [{d}]' if d != '' else ''), flush=True)
    if not ok: bad.append(name)
U = 'http://127.0.0.1:8765/race.html?driver=santa&vehicle=sleigh&seed=3&hints=0&teach=0&tier=lock&film=0&auto=1'
W = "() => { const S = window.__S = { warn: 0, warnOk: 0, burn: 0, burnOk: 0, sides: {}, rest: 0, restOk: 0, low: 9 }; const f = () => { const x = window.__race.fire(); if (x && window.__race.state().t > 0) { if (x.ph === 1 && x.t < 1) { S.warn++; if (x.flames && x.eyes && x.glow === x.side) S.warnOk++; S.low = Math.min(S.low, x.op); } if (x.ph === 2) { S.burn++; S.sides[x.side] = 1; if (x.flames && x.glow === x.side) S.burnOk++; } if (x.ph === 0) { S.rest++; if (!x.flames && !x.eyes && !x.glow) S.restOk++; } } requestAnimationFrame(f); }; f(); }"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    pg = b.new_page(viewport={'width': 400, 'height': 200}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    # the drawing is checked here, the waiting for the player in fire_test: with that wait off both sides burn early in one race (with it: 1.3 breaths a race)
    cfg = open('race_config.js').read(); assert cfg.count('near: [0.1, 0.16],') == 1; pg.route('**/race_config.js*', lambda r: r.fulfill(body=cfg.replace('near: [0.1, 0.16],', 'near: [0, 9],'), content_type='text/javascript'))
    pg.goto(U + '&track=lny', timeout=120000); pg.wait_for_function('window.__race', timeout=300000); pg.evaluate(W)
    pg.wait_for_function('(Object.keys(window.__S.sides).length === 2 && window.__race.fire().ph === 0) || window.__race.state().t > 130', timeout=900000, polling=200); S = pg.evaluate('window.__S'); x = pg.evaluate('window.__race.fire()')
    check('the warning shows on the side that will burn', S['warn'] > 3 and S['warnOk'] == S['warn'], f"{S['warnOk']} of {S['warn']} frames"); check('the glow never goes dark in the warning', S['low'] >= 0.3, round(S['low'], 2))
    check('flames on that side while it burns', S['burn'] > 5 and S['burnOk'] == S['burn'], f"{S['burnOk']} of {S['burn']} frames"); check('both sides in turn', len(S['sides']) == 2); check('all gone at rest', S['rest'] > 5 and S['restOk'] == S['rest'], f"{S['restOk']} of {S['rest']} frames"); check('five draws at most', x['meshes'] <= 5, x['meshes'])
    check('no page errors', not errs, errs[:1]); pg.close()
    for q, name in (('&track=lny&setpiece=0', 'off with setpiece=0'), ('&track=village', 'none on another globe')):
        pg = b.new_page(viewport={'width': 400, 'height': 200}); e2 = []; pg.on('pageerror', lambda e: e2.append(str(e))); pg.goto(U + q, timeout=120000); pg.wait_for_function('window.__race && window.__race.state().t > 0', timeout=300000, polling=200); check(name, pg.evaluate('window.__race.fire()') is None and not e2, e2[:1]); pg.close()
    b.close()
print(f"fire page: {'FAIL' if bad else 'PASS'} ({n - len(bad)} of {n})"); sys.exit(1 if bad else 0)
