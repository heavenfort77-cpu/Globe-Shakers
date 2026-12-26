# Race page gate (headless Chrome, software GPU: correctness and counts only, never fps).
# Runs a full village race on autopilot at 8 logic steps a frame with a Globe Shake at 25 s, then a restart in the same page.
# Checks: no page errors, every phase reached, both layouts used, draw calls and triangles within budget, memory flat
# across the restart. Saves stills to the folder given. Usage (from game/, server on 8765): python3 -I tests/race_page_test.py out/
import sys, os, json, time
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/race_out'; os.makedirs(OUT, exist_ok=True)
URL = 'http://127.0.0.1:8765/race.html?auto=1&fast=8&shake=25&tier=lock&debug=1'
ok, fail, notes = 0, 0, []
def check(name, cond, detail=''):
    global ok, fail
    if cond: ok += 1
    else: fail += 1; print(f'FAIL {name} {detail}')
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.set_default_navigation_timeout(180000)
    errors = []; pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.goto(URL); pg.wait_for_function('window.__race', timeout=120000)
    st = lambda: pg.evaluate('window.__race.state()'); cn = lambda: pg.evaluate('window.__race.counts()')
    maxc, maxt, layouts, phases, shots = 0, 0, set(), set(), {}
    want = [('start', 2), ('floor', 8), ('glass', 16), ('shake', 26.8), ('ceiling', 29), ('lap2', 50)]
    kidshot = False
    t0 = time.time()
    # waits for the race to finish (phase done); the wall-clock cap is only a safety stop (b79e: GitHub runners need
    # about 15-20 min here, the old 900 s cap ended a race at t=108.9 s before the player crossed the line)
    while time.time() - t0 < 2700:
        s = st(); c = cn(); maxc = max(maxc, c['calls']); maxt = max(maxt, c['triangles']); layouts.add(s['layout']); phases.add(s['phase'])
        if s['shake']: phases.add('shake%d' % s['shake'])
        phases.add('kid-' + s['tilt'])
        for name, at in want:
            if name not in shots and s['t'] >= at: pg.screenshot(path=f'{OUT}/race_{name}.png'); shots[name] = s['t']
        if not kidshot and s['tilt'] == 'hand' and s['t'] > 30: pg.screenshot(path=f'{OUT}/race_kid_hand.png'); kidshot = True
        if s['phase'] == 'done': break
        time.sleep(0.25)
    s = st(); mem1 = cn()
    check('race finished', s['phase'] == 'done', json.dumps(s))
    check('every phase reached', {'countdown', 'race', 'shake1', 'shake2', 'done', 'kid-eyes', 'kid-hand', 'kid-tilt'} <= phases, str(sorted(phases)))
    check('layout swapped by the shake', layouts == {'A', 'B'}, str(layouts))
    check('draw calls within 500', maxc < 500, str(maxc)); check('triangles within 0.5M', maxt < 500000, str(maxt))
    pg.screenshot(path=f'{OUT}/race_results.png')
    pg.evaluate('window.__race.restart()'); time.sleep(3); s2 = st(); mem2 = cn()
    check('restart in the same page', s2['phase'] in ('countdown', 'race') and s2['t'] < 10, json.dumps(s2))
    check('memory flat across restart', mem2['geometries'] <= mem1['geometries'] and mem2['textures'] <= mem1['textures'], f"{mem1} -> {mem2}")
    check('no page errors', not errors, ' | '.join(errors[:3]))
    # b124: the finished page is closed first: it went on racing (restart above) beside the phone page, which then missed its 300 s on slow runners
    pg.close()
    # phone sideways still from the same build (owner's phone is about 800 x 305)
    ph = b.new_page(viewport={'width': 800, 'height': 360}, has_touch=True, is_mobile=True); ph.set_default_navigation_timeout(180000)
    ph.goto('http://127.0.0.1:8765/race.html?auto=1&fast=8&tier=lock'); ph.wait_for_function('window.__race && window.__race.state().t > 6', timeout=300000)
    ph.screenshot(path=f'{OUT}/race_phone.png')
    b.close()
print(f'counts: peak draw calls {maxc}, peak triangles {maxt}; stills at race time ' + ', '.join(f'{k} {v:.1f}s' for k, v in shots.items()))
print(f'race page: {"PASS" if not fail else "FAIL"} ({ok} of {ok + fail})')
sys.exit(1 if fail else 0)
