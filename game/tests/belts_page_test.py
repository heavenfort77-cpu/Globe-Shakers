# b109 the workshop's conveyor belts on the page: the layout in play is drawn, arrows run and turn round with the belts, the pill comes,
# the player is carried, four draws, off with setpiece=0, not on other globes, no page errors.
# Usage: python3 -I tests/belts_page_test.py (server on 8765)
import sys
from playwright.sync_api import sync_playwright
bad = []; n = 0
def check(name, ok, d=''):
    global n; n += 1; print(('PASS ' if ok else 'FAIL ') + name + (f'  [{d}]' if d != '' else ''), flush=True)
    if not ok: bad.append(name)
U = 'http://127.0.0.1:8765/race.html?driver=santa&vehicle=sleigh&seed=5&hints=0&teach=0&tier=lock&film=0&auto=1'
W = """() => { const S = window.__S = { n: 0, lay: 0, green: 0, roll0: -1, roll: 0, sides: {}, under: 0 }; const f = () => { const x = window.__race.belts(), s = window.__race.state(); if (x && s.t > 0) { S.n++; if (x.layout === s.layout) S.lay++; if (x.green === x.side) S.green++; S.sides[x.side] = 1; if (S.roll0 < 0) S.roll0 = x.roll; S.roll = x.roll; if (x.under) S.under++; } requestAnimationFrame(f); }; f(); }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    pg = b.new_page(viewport={'width': 400, 'height': 200}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(U + '&track=workshop', timeout=120000); pg.wait_for_function('window.__race', timeout=300000); pg.evaluate(W)
    pg.wait_for_function('(Object.keys(window.__S.sides).length === 2 && window.__S.under > 5) || window.__race.state().t > 60', timeout=900000, polling=200); S = pg.evaluate('window.__S'); x = pg.evaluate('window.__race.belts()')
    check('the belts of the layout in play are drawn', S['n'] > 20 and S['lay'] == S['n'], f"{S['lay']} of {S['n']} frames"); check('the green arrows are on the belt that runs forward', S['green'] == S['n'], f"{S['green']} of {S['n']}"); check('both sides take turns', len(S['sides']) == 2); check('the arrows run', S['roll'] > S['roll0'], f"{S['roll0']} to {S['roll']}")
    check('the pill came and a belt carried the player', x['told'] and S['under'] > 5, S['under']); check('four draws at most', x['meshes'] <= 4, x['meshes'])
    check('no page errors', not errs, errs[:1]); pg.close()
    for q, name in (('&track=workshop&setpiece=0', 'off with setpiece=0'), ('&track=village', 'none on another globe')):
        pg = b.new_page(viewport={'width': 400, 'height': 200}); e2 = []; pg.on('pageerror', lambda e: e2.append(str(e))); pg.goto(U + q, timeout=120000); pg.wait_for_function('window.__race && window.__race.state().t > 0', timeout=300000, polling=200); check(name, pg.evaluate('window.__race.belts()') is None and not e2, e2[:1]); pg.close()
    b.close()
print(f"belts page: {'FAIL' if bad else 'PASS'} ({n - len(bad)} of {n})"); sys.exit(1 if bad else 0)
