# b107 Halloween's ghosts on the page: they rise in the warning while the lights dip, three at most, all gone at rest with the lights
# back at full; the lights go nearly out when the player is caught and come back; two draws, off with setpiece=0, not on other
# globes, no page errors. Usage: python3 -I tests/ghosts_page_test.py (server on 8765)
import sys
from playwright.sync_api import sync_playwright
bad = []; n = 0
def check(name, ok, d=''):
    global n; n += 1; print(('PASS ' if ok else 'FAIL ') + name + (f'  [{d}]' if d != '' else ''), flush=True)
    if not ok: bad.append(name)
U = 'http://127.0.0.1:8765/race.html?driver=santa&vehicle=sleigh&seed=5&hints=0&teach=0&tier=lock&film=0&auto=1'
W = "() => { const S = window.__S = { warn: 0, warnOk: 0, out: 0, outOk: 0, rest: 0, restOk: 0, restT: 0, dip: 1, runs: 0, last: 0 }; const f = () => { const x = window.__race.ghosts(), t = window.__race.state().t; if (x && t > 0) { if (x.ph !== S.last) { if (S.last === 2) S.runs++; S.last = x.ph; S.restT = t; } if (x.ph === 1 && x.t < 0.5) { S.warn++; if (x.shown && x.up === 2) S.warnOk++; } if (x.ph === 2) { S.out++; if (x.shown && x.up <= 2) S.outOk++; if (!x.dark) S.dip = Math.min(S.dip, x.share); } if (x.ph === 0 && !(x.dark > 0) && t - S.restT > 4) { S.rest++; if (!x.shown && !x.up && x.share === 1) S.restOk++; } } requestAnimationFrame(f); }; f(); }"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    pg = b.new_page(viewport={'width': 400, 'height': 200}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(U + '&track=halloween', timeout=120000); pg.wait_for_function('window.__race', timeout=300000); pg.evaluate(W)
    pg.wait_for_function('(window.__S.runs >= 1 && window.__S.rest > 5) || window.__race.state().t > 90', timeout=900000, polling=200); S = pg.evaluate('window.__S'); x = pg.evaluate('window.__race.ghosts()')
    check('both ghosts (b117: two) up at the end of the warning', S['warn'] > 1 and S['warnOk'] == S['warn'], f"{S['warnOk']} of {S['warn']} frames"); check('drawn while they cross', S['out'] > 5 and S['outOk'] == S['out'], f"{S['outOk']} of {S['out']} frames"); check('the lights dip while they are out, road still lit', 0.6 <= S['dip'] <= 0.85, S['dip'])
    check('at rest: no ghosts, the lights at full', S['rest'] > 5 and S['restOk'] == S['rest'], f"{S['restOk']} of {S['rest']} frames"); check('two draws at most', x['meshes'] <= 2, x['meshes'])
    # caught: the test sets the dark as a touch would, on the road (a Globe Shake keeps the lights on)
    pg.wait_for_function('!window.__race.state().shake && !window.__race.ceiling().on && (window.__race.ghostDark(), true)', timeout=300000); pg.wait_for_function('window.__race.ghosts().share < 0.3', timeout=300000); check('caught: the lights go nearly out', True); pg.wait_for_function('window.__race.ghosts().dark <= 0', timeout=300000, polling=100); pg.wait_for_function('window.__race.ghosts().share > 0.7', timeout=300000); check('and come back', True)
    check('no page errors', not errs, errs[:1]); pg.close()
    for q, name in (('&track=halloween&setpiece=0', 'off with setpiece=0'), ('&track=village', 'none on another globe')):
        pg = b.new_page(viewport={'width': 400, 'height': 200}); e2 = []; pg.on('pageerror', lambda e: e2.append(str(e))); pg.goto(U + q, timeout=120000); pg.wait_for_function('window.__race && window.__race.state().t > 0', timeout=300000, polling=200); check(name, pg.evaluate('window.__race.ghosts()') is None and not e2, e2[:1]); pg.close()
    b.close()
print(f"ghosts page: {'FAIL' if bad else 'PASS'} ({n - len(bad)} of {n})"); sys.exit(1 if bad else 0)
