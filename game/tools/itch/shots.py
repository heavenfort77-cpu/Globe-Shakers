# store screenshots from the exact build, served from the unzipped itch zip: 1920 x 1080, default tier. The race runs in a small
# window up to the chosen moment (a software GPU draws about a frame a second at full size), held in steps so the same moment
# comes back every time, then the window grows and one more step is drawn. After a change to the driving, look for new moments.
# Usage: python3 -I shots.py <base url> <out dir> [1,2,..]
import sys, os
from playwright.sync_api import sync_playwright
BASE, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True); STEP = 0.35
# name, globe (None = the shelf), race time
SHOTS = [('1 Shelf', None, 0), ('2 The Kid', 'easter', 4.55), ('3 Ghosts', 'halloween', 35.35), ('4 Globe Shake', 'halloween', 38.15), ('5 Dragon fire', 'lny', 26.95)]
only = sys.argv[3].split(',') if len(sys.argv) > 3 else None
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for name, globe, at in SHOTS:
        if only and name.split(' ')[0] not in only: continue
        errs = []; pg = b.new_page(viewport={'width': 640, 'height': 360} if globe else {'width': 1920, 'height': 1080}); pg.on('pageerror', lambda e: errs.append(str(e)))
        if not globe:
            pg.goto(BASE + 'index.html?skipintro=1&norace=1', timeout=120000); pg.wait_for_function('window.__game && window.__game.ready', timeout=300000); pg.wait_for_timeout(2500)
        else:
            pg.goto(BASE + f'race.html?hints=0&teach=0&film=0&tier=lock&auto=1&fast=2&seed=5&track={globe}', timeout=120000)
            pg.wait_for_function('window.__race && window.__race.state', timeout=600000); pg.evaluate('__race.stopAt(0)'); t = 0
            while t < at - 0.001:
                t = min(at, t + STEP); pg.evaluate('t => __race.stopAt(t)', t); pg.wait_for_function('t => __race.state().t >= t - 0.001', arg=t, timeout=300000, polling='raf')
            pg.set_viewport_size({'width': 1920, 'height': 1080}); pg.wait_for_timeout(1500)
            pg.evaluate('t => __race.stopAt(t)', at + 0.04); pg.wait_for_function('t => __race.state().t >= t', arg=at + 0.03, timeout=300000, polling='raf'); pg.wait_for_timeout(600)
        pg.screenshot(path=f'{OUT}/{name}.png', timeout=120000); print(name, 'errors', errs[:1], flush=True); pg.close()
    b.close()
