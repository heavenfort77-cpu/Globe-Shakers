# b108 the ice palace's bare ice on the page: the sheets of the layout in play are drawn (one draw), the pill comes before the first
# sheet, the player's kart slides on it, off with setpiece=0, not on other globes, no page errors.
# Usage: python3 -I tests/ice_page_test.py (server on 8765)
import sys
from playwright.sync_api import sync_playwright
bad = []; n = 0
def check(name, ok, d=''):
    global n; n += 1; print(('PASS ' if ok else 'FAIL ') + name + (f'  [{d}]' if d != '' else ''), flush=True)
    if not ok: bad.append(name)
U = 'http://127.0.0.1:8765/race.html?driver=santa&vehicle=sleigh&seed=5&hints=0&teach=0&tier=lock&film=0&auto=1'
W = "() => { const S = window.__S = { on: 0, slide: 0, off: 0, offSlide: 0, layout: 0, frames: 0, toldFirst: null }; const f = () => { const x = window.__race.ice(), s = window.__race.state(); if (x && s.t > 0) { S.frames++; if (x.shown === s.layout) S.layout++; if (x.under > 0) { S.on++; if (S.toldFirst === null) S.toldFirst = x.told; S.slide = Math.max(S.slide, x.slide); } else { S.off++; S.offSlide = Math.max(S.offSlide, x.slide); } } requestAnimationFrame(f); }; f(); }"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    pg = b.new_page(viewport={'width': 400, 'height': 200}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(U + '&track=ice', timeout=120000); pg.wait_for_function('window.__race', timeout=300000); pg.evaluate(W)
    pg.wait_for_function('(window.__S.on > 20 && window.__race.state().t > 18) || window.__race.state().t > 60', timeout=900000, polling=200); S = pg.evaluate('window.__S'); x = pg.evaluate('window.__race.ice()')
    check('the ice of the layout in play is drawn', S['frames'] > 20 and S['layout'] == S['frames'], f"{S['layout']} of {S['frames']} frames"); check('the pill came before the first sheet', S['toldFirst'] is True)
    check('the player slides on it, and only there', S['slide'] >= 0.08 and S['offSlide'] == 0, f"{S['slide']} over {S['on']} frames on ice"); check('one mesh a layout', x['meshes'] == 2, x['meshes']); check('no page errors', not errs, errs[:1]); pg.close()
    for q, name in (('&track=ice&setpiece=0', 'off with setpiece=0'), ('&track=village', 'none on another globe')):
        pg = b.new_page(viewport={'width': 400, 'height': 200}); e2 = []; pg.on('pageerror', lambda e: e2.append(str(e))); pg.goto(U + q, timeout=120000); pg.wait_for_function('window.__race && window.__race.state().t > 0', timeout=300000, polling=200); check(name, pg.evaluate('window.__race.ice()') is None and not e2, e2[:1]); pg.close()
    b.close()
print(f"ice page: {'FAIL' if bad else 'PASS'} ({n - len(bad)} of {n})"); sys.exit(1 if bad else 0)
