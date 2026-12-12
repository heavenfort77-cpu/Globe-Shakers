# b53 stills of the new moves from the play camera (headless, software GPU: looks only, never fps). Village on
# autopilot (the pro bot takes loops and rides); saves: loop climbing, loop upside down on the ceiling, loop coming
# down, snow-ride start, mid-ride, ribbon ahead. Usage (from game/, server on 8765): python3 -I tests/moves_stills.py out/ [W H]
import sys, os, time
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
W, H = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (800, 305)
URL = 'http://127.0.0.1:8765/race.html?track=village&auto=1&fast=1&tier=lock'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': W, 'height': H})
    errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL); pg.wait_for_function('window.__race', timeout=180000)
    got, t0, prev = {}, time.time(), None
    while time.time() - t0 < 600 and len(got) < 6:
        m = pg.evaluate('window.__race.moves()'); s = pg.evaluate('window.__race.state()')
        name = None
        if m['hop'] and m['kind'] == 1:
            if m['ny'] > 0.3 and 'loop_1_climb' not in got and prev != 'loop': name = 'loop_1_climb'
            elif m['ny'] < -0.75 and 'loop_2_ceiling' not in got: name = 'loop_2_ceiling'
            elif m['ny'] > -0.2 and 'loop_2_ceiling' in got and 'loop_3_down' not in got: name = 'loop_3_down'
        if m['hop'] and m['kind'] == 2:
            if 'ride_1_start' not in got: name = 'ride_1_start'
            elif 'ride_2_mid' not in got and time.time() - got['ride_1_start'] > 1.0: name = 'ride_2_mid'
        if not m['hop'] and m['curReady'] >= 0 and 'ride_0_ring' not in got: name = 'ride_0_ring'
        if name: pg.screenshot(path=f'{OUT}/{name}.png'); got[name] = time.time(); print(name, 'race t', round(s['t'], 1), 'normal y', round(m['ny'], 2))
        prev = 'loop' if (m['hop'] and m['kind'] == 1) else None
    print('errors', len(errors), errors[:2]); print('got', len(got), 'of 6')
    b.close()
